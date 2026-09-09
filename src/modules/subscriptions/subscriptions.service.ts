import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  PaymentSessionStatus,
  Prisma,
  SubscriptionStatus,
} from '../../generated/prisma/client';
import { APP_CONFIG, type AppConfig } from '../../common/config';
import { newId } from '../../common/ids';
import { PrismaService } from '../../common/prisma';
import { WaveClient } from '../payments/wave.client';
import {
  formatWaveAmount,
  parseWaveAmountToCents,
} from '../payments/wave.signature';
import type { WaveWebhookPayload } from '../payments/wave.types';
import {
  SUBSCRIPTION_CLIENT_REF_PREFIX,
  type SubscriptionCheckoutSummary,
  type SubscriptionSummary,
} from './subscription.types';

@Injectable()
export class SubscriptionsService {
  private readonly logger = new Logger(SubscriptionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly wave: WaveClient,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  isSubscriptionClientReference(clientReference: string | undefined): boolean {
    return (
      clientReference !== undefined &&
      clientReference.startsWith(SUBSCRIPTION_CLIENT_REF_PREFIX)
    );
  }

  async createPendingForBusiness(businessId: string): Promise<void> {
    await this.prisma.businessSubscription.create({
      data: {
        id: newId(),
        businessId,
        status: SubscriptionStatus.PENDING,
        amountCents: this.config.SUBSCRIPTION_PRICE_CENTS,
        currency: this.config.SUBSCRIPTION_CURRENCY,
      },
    });
  }

  async isActive(businessId: string): Promise<boolean> {
    const subscription = await this.prisma.businessSubscription.findUnique({
      where: { businessId },
    });
    if (subscription === null) {
      return false;
    }
    return this.isSubscriptionActive(subscription);
  }

  async getStatus(businessId: string): Promise<SubscriptionSummary> {
    const subscription = await this.prisma.businessSubscription.findUnique({
      where: { businessId },
    });
    if (subscription === null) {
      throw new NotFoundException('Subscription not found for this business.');
    }
    return this.toSummary(subscription);
  }

  async createCheckout(
    businessId: string,
  ): Promise<SubscriptionCheckoutSummary> {
    const subscription = await this.prisma.businessSubscription.findUnique({
      where: { businessId },
    });
    if (subscription === null) {
      throw new NotFoundException('Subscription not found for this business.');
    }

    if (this.isSubscriptionActive(subscription)) {
      throw new BadRequestException('Subscription is already active.');
    }

    const pending = await this.prisma.subscriptionPayment.findFirst({
      where: {
        subscriptionId: subscription.id,
        status: PaymentSessionStatus.PENDING,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (pending !== null) {
      return this.toCheckoutSummary(pending);
    }

    const amountCents = subscription.amountCents;
    const currency = subscription.currency;
    const amount = formatWaveAmount(amountCents, currency);
    const paymentId = newId();
    const clientReference = `${SUBSCRIPTION_CLIENT_REF_PREFIX}${paymentId}`;

    const session = await this.wave.createSession({
      amount,
      currency,
      clientReference,
      ...(this.config.WAVE_SUCCESS_URL !== undefined
        ? { successUrl: this.config.WAVE_SUCCESS_URL }
        : {}),
      ...(this.config.WAVE_ERROR_URL !== undefined
        ? { errorUrl: this.config.WAVE_ERROR_URL }
        : {}),
    });

    const ttlMinutes = this.config.SUBSCRIPTION_CHECKOUT_TTL_MINUTES;
    const defaultExpires = new Date(Date.now() + ttlMinutes * 60_000);
    const sessionExpires =
      session.when_expires !== undefined &&
      session.when_expires !== null &&
      session.when_expires.length > 0
        ? new Date(session.when_expires)
        : defaultExpires;

    let payment;
    try {
      payment = await this.prisma.subscriptionPayment.create({
        data: {
          id: paymentId,
          businessId,
          subscriptionId: subscription.id,
          sessionId: session.id,
          clientReference,
          launchUrl: session.wave_launch_url,
          amountCents,
          currency,
          status: PaymentSessionStatus.PENDING,
          expiresAt: sessionExpires,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const raced = await this.prisma.subscriptionPayment.findFirst({
          where: {
            subscriptionId: subscription.id,
            status: PaymentSessionStatus.PENDING,
            expiresAt: { gt: new Date() },
          },
          orderBy: { createdAt: 'desc' },
        });
        if (raced !== null) {
          return this.toCheckoutSummary(raced);
        }
      }
      throw error;
    }

    return this.toCheckoutSummary(payment);
  }

  async handleWebhookPayload(payload: WaveWebhookPayload): Promise<void> {
    const clientReference =
      typeof payload.data.client_reference === 'string'
        ? payload.data.client_reference
        : undefined;

    if (!this.isSubscriptionClientReference(clientReference)) {
      return;
    }

    const already = await this.prisma.subscriptionPayment.findFirst({
      where: { webhookEventId: payload.id },
    });
    if (already !== null) {
      return;
    }

    switch (payload.type) {
      case 'checkout.session.completed':
        await this.markPaidFromWebhook(payload);
        break;
      case 'checkout.session.payment_failed':
        await this.markFailedFromWebhook(payload);
        break;
      default:
        this.logger.debug({ type: payload.type }, 'Ignoring Wave webhook type');
    }
  }

  async expireDueSubscriptions(): Promise<number> {
    const due = await this.prisma.businessSubscription.findMany({
      where: {
        status: SubscriptionStatus.ACTIVE,
        currentPeriodEnd: { lt: new Date() },
      },
      take: 50,
    });

    let count = 0;
    for (const subscription of due) {
      const result = await this.prisma.businessSubscription.updateMany({
        where: {
          id: subscription.id,
          status: SubscriptionStatus.ACTIVE,
        },
        data: { status: SubscriptionStatus.EXPIRED },
      });
      if (result.count > 0) {
        count += 1;
      }
    }
    return count;
  }

  private async markPaidFromWebhook(
    payload: WaveWebhookPayload,
  ): Promise<void> {
    const sessionId = payload.data.id;
    const clientReference = payload.data.client_reference as string;

    const payment = await this.prisma.subscriptionPayment.findFirst({
      where: {
        OR: [{ sessionId }, { clientReference }],
      },
      include: { subscription: true },
    });

    if (payment === null) {
      this.logger.warn(
        { sessionId, clientReference },
        'Subscription payment not found for Wave webhook',
      );
      throw new ServiceUnavailableException(
        'Subscription payment record not found; retry later.',
      );
    }

    if (payment.status === PaymentSessionStatus.PAID) {
      if (payment.webhookEventId === null) {
        await this.prisma.subscriptionPayment.update({
          where: { id: payment.id },
          data: { webhookEventId: payload.id },
        });
      }
      return;
    }

    if (payment.status !== PaymentSessionStatus.PENDING) {
      return;
    }

    this.assertWebhookPaymentPayload(payload, payment);

    const periodMs = this.config.SUBSCRIPTION_PERIOD_DAYS * 24 * 60 * 60_000;
    const now = new Date();
    const periodEnd = new Date(now.getTime() + periodMs);

    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.subscriptionPayment.updateMany({
        where: {
          id: payment.id,
          status: PaymentSessionStatus.PENDING,
        },
        data: {
          status: PaymentSessionStatus.PAID,
          webhookEventId: payload.id,
        },
      });
      if (claimed.count === 0) {
        return;
      }

      await tx.businessSubscription.update({
        where: { id: payment.subscriptionId },
        data: {
          status: SubscriptionStatus.ACTIVE,
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
        },
      });
    });
  }

  private async markFailedFromWebhook(
    payload: WaveWebhookPayload,
  ): Promise<void> {
    const sessionId = payload.data.id;
    const payment = await this.prisma.subscriptionPayment.findFirst({
      where: { sessionId },
    });
    if (payment === null || payment.status !== PaymentSessionStatus.PENDING) {
      return;
    }

    this.logger.warn(
      { paymentId: payment.id, eventId: payload.id },
      'Wave subscription payment_failed',
    );

    try {
      await this.prisma.subscriptionPayment.update({
        where: { id: payment.id },
        data: { webhookEventId: payload.id },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return;
      }
      throw error;
    }
  }

  private assertWebhookPaymentPayload(
    payload: WaveWebhookPayload,
    payment: { amountCents: number; currency: string },
  ): void {
    const amount = payload.data.amount;
    const currency = payload.data.currency;
    if (
      amount === undefined ||
      amount.length === 0 ||
      currency === undefined ||
      currency.length === 0
    ) {
      throw new ServiceUnavailableException(
        'Webhook missing amount or currency.',
      );
    }
    if (payload.data.checkout_status !== 'complete') {
      throw new ServiceUnavailableException(
        'Webhook checkout_status is not complete.',
      );
    }
    if (payload.data.payment_status !== 'succeeded') {
      throw new ServiceUnavailableException(
        'Webhook payment_status is not succeeded.',
      );
    }
    const cents = parseWaveAmountToCents(amount, currency);
    if (cents !== payment.amountCents || currency !== payment.currency) {
      this.logger.error(
        {
          expectedCents: payment.amountCents,
          gotCents: cents,
          expectedCurrency: payment.currency,
          gotCurrency: currency,
        },
        'Wave subscription amount/currency mismatch',
      );
      throw new ServiceUnavailableException('Wave amount/currency mismatch.');
    }
  }

  private isSubscriptionActive(subscription: {
    status: SubscriptionStatus;
    currentPeriodEnd: Date | null;
  }): boolean {
    return (
      subscription.status === SubscriptionStatus.ACTIVE &&
      subscription.currentPeriodEnd !== null &&
      subscription.currentPeriodEnd > new Date()
    );
  }

  private toSummary(subscription: {
    status: SubscriptionStatus;
    amountCents: number;
    currency: string;
    currentPeriodStart: Date | null;
    currentPeriodEnd: Date | null;
  }): SubscriptionSummary {
    const active = this.isSubscriptionActive(subscription);
    return {
      status: subscription.status,
      amountCents: subscription.amountCents,
      currency: subscription.currency,
      currentPeriodStart: subscription.currentPeriodStart,
      currentPeriodEnd: subscription.currentPeriodEnd,
      active,
      checkoutRequired: !active,
    };
  }

  private toCheckoutSummary(payment: {
    id: string;
    sessionId: string | null;
    launchUrl: string | null;
    status: PaymentSessionStatus;
    expiresAt: Date;
    amountCents: number;
    currency: string;
  }): SubscriptionCheckoutSummary {
    const now = new Date();
    const isLive =
      payment.status === PaymentSessionStatus.PENDING &&
      payment.expiresAt > now;

    return {
      id: payment.id,
      sessionId: payment.sessionId,
      launchUrl: isLive ? payment.launchUrl : null,
      status: payment.status,
      expiresAt: payment.expiresAt,
      amountCents: payment.amountCents,
      currency: payment.currency,
    };
  }
}
