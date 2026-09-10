import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  BillingInterval,
  PaymentSessionStatus,
  Prisma,
  SubscriptionPlanTier,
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

type SubscriptionRecord = {
  status: SubscriptionStatus;
  planTier: SubscriptionPlanTier;
  billingInterval: BillingInterval | null;
  amountCents: number;
  currency: string;
  trialEndsAt: Date | null;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
};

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
    const now = new Date();
    const trialDays = this.config.SUBSCRIPTION_TRIAL_DAYS;
    const trialEndsAt = new Date(now.getTime() + trialDays * 24 * 60 * 60_000);

    await this.prisma.businessSubscription.create({
      data: {
        id: newId(),
        businessId,
        status: SubscriptionStatus.TRIALING,
        planTier: SubscriptionPlanTier.STARTER,
        amountCents: 0,
        currency: this.config.SUBSCRIPTION_CURRENCY,
        trialEndsAt,
        currentPeriodStart: now,
        currentPeriodEnd: trialEndsAt,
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
    return this.summarize(subscription);
  }

  summarize(subscription: SubscriptionRecord): SubscriptionSummary {
    return this.toSummary(subscription);
  }

  async createCheckout(
    businessId: string,
    interval: BillingInterval = BillingInterval.MONTHLY,
  ): Promise<SubscriptionCheckoutSummary> {
    const subscription = await this.prisma.businessSubscription.findUnique({
      where: { businessId },
    });
    if (subscription === null) {
      throw new NotFoundException('Subscription not found for this business.');
    }

    if (this.isPaidBusinessActive(subscription)) {
      throw new BadRequestException('Subscription is already active.');
    }

    const pending = await this.prisma.subscriptionPayment.findFirst({
      where: {
        subscriptionId: subscription.id,
        status: PaymentSessionStatus.PENDING,
        billingInterval: interval,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (pending !== null) {
      return this.toCheckoutSummary(pending);
    }

    const amountCents = this.checkoutAmountCents(interval);
    const currency = this.config.SUBSCRIPTION_CURRENCY;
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
          billingInterval: interval,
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
            billingInterval: interval,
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
    const now = new Date();
    const due = await this.prisma.businessSubscription.findMany({
      where: {
        OR: [
          {
            status: SubscriptionStatus.ACTIVE,
            currentPeriodEnd: { lt: now },
          },
          {
            status: SubscriptionStatus.TRIALING,
            currentPeriodEnd: { lt: now },
          },
        ],
      },
      take: 50,
    });

    let count = 0;
    for (const subscription of due) {
      const result = await this.prisma.businessSubscription.updateMany({
        where: {
          id: subscription.id,
          status: subscription.status,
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

    const interval = payment.billingInterval ?? BillingInterval.MONTHLY;
    const periodDays =
      interval === BillingInterval.ANNUAL
        ? this.config.SUBSCRIPTION_ANNUAL_PERIOD_DAYS
        : this.config.SUBSCRIPTION_PERIOD_DAYS;
    const periodMs = periodDays * 24 * 60 * 60_000;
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
          planTier: SubscriptionPlanTier.BUSINESS,
          billingInterval: interval,
          amountCents: payment.amountCents,
          trialEndsAt: null,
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

  private checkoutAmountCents(interval: BillingInterval): number {
    return interval === BillingInterval.ANNUAL
      ? this.config.SUBSCRIPTION_ANNUAL_PRICE_CENTS
      : this.config.SUBSCRIPTION_PRICE_CENTS;
  }

  private isPaidBusinessActive(subscription: SubscriptionRecord): boolean {
    return (
      subscription.status === SubscriptionStatus.ACTIVE &&
      subscription.planTier === SubscriptionPlanTier.BUSINESS &&
      subscription.currentPeriodEnd !== null &&
      subscription.currentPeriodEnd > new Date()
    );
  }

  private isOnTrial(subscription: SubscriptionRecord): boolean {
    return (
      subscription.status === SubscriptionStatus.TRIALING &&
      subscription.currentPeriodEnd !== null &&
      subscription.currentPeriodEnd > new Date()
    );
  }

  private isSubscriptionActive(subscription: SubscriptionRecord): boolean {
    return (
      this.isPaidBusinessActive(subscription) || this.isOnTrial(subscription)
    );
  }

  private toSummary(subscription: SubscriptionRecord): SubscriptionSummary {
    const onTrial = this.isOnTrial(subscription);
    const active = this.isSubscriptionActive(subscription);
    return {
      status: subscription.status,
      planTier: subscription.planTier,
      billingInterval: subscription.billingInterval,
      amountCents: subscription.amountCents,
      currency: subscription.currency,
      trialEndsAt: subscription.trialEndsAt,
      currentPeriodStart: subscription.currentPeriodStart,
      currentPeriodEnd: subscription.currentPeriodEnd,
      active,
      onTrial,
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
    billingInterval: BillingInterval | null;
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
      billingInterval: payment.billingInterval ?? BillingInterval.MONTHLY,
    };
  }
}
