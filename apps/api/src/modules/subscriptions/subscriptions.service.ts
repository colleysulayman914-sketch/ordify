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
  ChargeAttempt,
  PaymentSessionStatus,
  Prisma,
  SubscriptionPlanTier,
  SubscriptionStatus,
} from '../../generated/prisma/client';
import { APP_CONFIG, type AppConfig } from '../../common/config';
import { newId } from '../../common/ids';
import { PrismaService } from '../../common/prisma';
import {
  ModemChargeRejectedError,
  ModemChargeUnknownError,
  ModemClient,
} from '../payments/modem.client';
import {
  centsToDalasis,
  modemAmountMatches,
} from '../payments/modem.signature';
import type { ModemNetwork, ModemWebhookEvent } from '../payments/modem.types';
import { clientReferenceFromMetadata } from '../payments/modem.types';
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

type SubscriptionPaymentRow = {
  id: string;
  sessionId: string | null;
  launchUrl: string | null;
  status: PaymentSessionStatus;
  chargeState: ChargeAttempt;
  expiresAt: Date;
  amountCents: number;
  currency: string;
  billingInterval: BillingInterval | null;
  clientReference: string;
  webhookEventId: string | null;
  subscriptionId: string;
};

@Injectable()
export class SubscriptionsService {
  private readonly logger = new Logger(SubscriptionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly modem: ModemClient,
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

  /** Platform admins use the dashboard without a paid Modem checkout. */
  platformAdminSummary(): SubscriptionSummary {
    const now = new Date();
    const periodEnd = new Date(now);
    periodEnd.setUTCFullYear(periodEnd.getUTCFullYear() + 100);
    return this.summarize({
      status: SubscriptionStatus.ACTIVE,
      planTier: SubscriptionPlanTier.BUSINESS,
      billingInterval: null,
      amountCents: 0,
      currency: this.config.SUBSCRIPTION_CURRENCY,
      trialEndsAt: null,
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
    });
  }

  summarize(subscription: SubscriptionRecord): SubscriptionSummary {
    return this.toSummary(subscription);
  }

  async createCheckout(
    businessId: string,
    interval: BillingInterval,
    network: ModemNetwork,
    accountNumber: string,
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

    const open = await this.prisma.subscriptionPayment.findFirst({
      where: {
        subscriptionId: subscription.id,
        billingInterval: interval,
        expiresAt: { gt: new Date() },
        status: {
          in: [PaymentSessionStatus.PENDING, PaymentSessionStatus.FAILED],
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (
      open !== null &&
      open.status === PaymentSessionStatus.PENDING &&
      open.chargeState !== ChargeAttempt.IDLE
    ) {
      return this.toCheckoutSummary(open);
    }

    const amountCents = this.checkoutAmountCents(interval);
    const currency = this.config.SUBSCRIPTION_CURRENCY;
    let payment: SubscriptionPaymentRow;

    if (open !== null) {
      payment = open;
    } else {
      const paymentId = newId();
      const clientReference = `${SUBSCRIPTION_CLIENT_REF_PREFIX}${paymentId}`;
      const ttlMinutes = this.config.SUBSCRIPTION_CHECKOUT_TTL_MINUTES;
      const expiresAt = new Date(Date.now() + ttlMinutes * 60_000);
      try {
        payment = await this.prisma.subscriptionPayment.create({
          data: {
            id: paymentId,
            businessId,
            subscriptionId: subscription.id,
            sessionId: null,
            clientReference,
            launchUrl: null,
            amountCents,
            currency,
            chargeState: ChargeAttempt.IDLE,
            billingInterval: interval,
            status: PaymentSessionStatus.PENDING,
            expiresAt,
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
            return this.submitCharge(raced, network, accountNumber);
          }
        }
        throw error;
      }
    }

    return this.submitCharge(payment, network, accountNumber);
  }

  async handleWebhookPayload(event: ModemWebhookEvent): Promise<void> {
    const clientReference = clientReferenceFromMetadata(
      event.payload?.metadata,
    );
    const eventName = event.event;
    const chargeId = event.payload?.id;

    if (chargeId !== undefined && chargeId.length > 0) {
      const already = await this.prisma.subscriptionPayment.findFirst({
        where: { webhookEventId: chargeId },
      });
      if (already !== null) {
        return;
      }
    }

    if (
      clientReference !== undefined &&
      !this.isSubscriptionClientReference(clientReference) &&
      event.payload?.payment_intent_id === undefined
    ) {
      return;
    }

    switch (eventName) {
      case 'charge.succeeded':
        await this.markPaidFromWebhook(event);
        break;
      case 'charge.failed':
      case 'charge.cancelled':
      case 'payment_intent.cancelled':
        await this.markFailedFromWebhook(event);
        break;
      default:
        this.logger.debug({ event: eventName }, 'Ignoring Modem webhook event');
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

  private async submitCharge(
    payment: SubscriptionPaymentRow,
    network: ModemNetwork,
    accountNumber: string,
  ): Promise<SubscriptionCheckoutSummary> {
    const claimed = await this.prisma.subscriptionPayment.updateMany({
      where: {
        id: payment.id,
        chargeState: ChargeAttempt.IDLE,
        status: {
          in: [PaymentSessionStatus.PENDING, PaymentSessionStatus.FAILED],
        },
        expiresAt: { gt: new Date() },
      },
      data: {
        chargeState: ChargeAttempt.SUBMITTING,
        status: PaymentSessionStatus.PENDING,
        sessionId: null,
      },
    });
    if (claimed.count === 0) {
      const current = await this.prisma.subscriptionPayment.findUnique({
        where: { id: payment.id },
      });
      if (current === null) {
        throw new NotFoundException('Subscription checkout not found.');
      }
      return this.toCheckoutSummary(current);
    }

    try {
      const intent = await this.modem.createDirectCharge({
        amountDalasis: centsToDalasis(payment.amountCents),
        currency: payment.currency,
        network,
        accountNumber,
        clientReference: payment.clientReference,
      });
      const updated = await this.prisma.subscriptionPayment.update({
        where: { id: payment.id },
        data: {
          sessionId: intent.paymentIntentId,
          chargeState: ChargeAttempt.CHARGED,
          launchUrl: null,
          ...(intent.expiresAt !== null
            ? { expiresAt: new Date(intent.expiresAt) }
            : {}),
        },
      });
      return this.toCheckoutSummary(updated);
    } catch (error) {
      if (error instanceof ModemChargeRejectedError) {
        await this.prisma.subscriptionPayment.updateMany({
          where: {
            id: payment.id,
            chargeState: ChargeAttempt.SUBMITTING,
          },
          data: {
            chargeState: ChargeAttempt.IDLE,
            status: PaymentSessionStatus.PENDING,
          },
        });
        throw new BadRequestException(
          'Mobile money rejected that number. Check the network and the number (7 digits, without +220).',
        );
      }

      await this.prisma.subscriptionPayment.updateMany({
        where: {
          id: payment.id,
          chargeState: ChargeAttempt.SUBMITTING,
        },
        data: { chargeState: ChargeAttempt.UNKNOWN },
      });
      const current = await this.prisma.subscriptionPayment.findUnique({
        where: { id: payment.id },
      });
      if (!(error instanceof ModemChargeUnknownError)) {
        this.logger.error(
          {
            paymentId: payment.id,
            err: error instanceof Error ? error.message : String(error),
          },
          'Modem subscription charge ended in an unknown state',
        );
      }
      if (current === null) {
        throw new ServiceUnavailableException(
          'Payment is being confirmed. Do not pay again.',
        );
      }
      return this.toCheckoutSummary(current);
    }
  }

  private async markPaidFromWebhook(event: ModemWebhookEvent): Promise<void> {
    const payload = event.payload;
    const chargeId = payload?.id ?? '';
    const clientReference = clientReferenceFromMetadata(payload?.metadata);
    const sessionId =
      typeof payload?.payment_intent_id === 'string'
        ? payload.payment_intent_id
        : undefined;

    if (sessionId === undefined && clientReference === undefined) {
      throw new ServiceUnavailableException(
        'Charge event missing a payment reference.',
      );
    }

    const payment = await this.prisma.subscriptionPayment.findFirst({
      where: {
        OR: [
          ...(sessionId !== undefined ? [{ sessionId }] : []),
          ...(clientReference !== undefined ? [{ clientReference }] : []),
        ],
      },
      include: { subscription: true },
    });

    if (payment === null) {
      this.logger.warn(
        { sessionId, clientReference },
        'Subscription payment not found for Modem webhook',
      );
      throw new ServiceUnavailableException(
        'Subscription payment record not found; retry later.',
      );
    }

    if (payment.status === PaymentSessionStatus.PAID) {
      if (payment.webhookEventId === null && chargeId.length > 0) {
        await this.prisma.subscriptionPayment.update({
          where: { id: payment.id },
          data: { webhookEventId: chargeId },
        });
      }
      return;
    }

    if (
      payment.status !== PaymentSessionStatus.PENDING &&
      payment.status !== PaymentSessionStatus.FAILED
    ) {
      return;
    }

    this.assertWebhookAmount(payload, payment);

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
          status: {
            in: [PaymentSessionStatus.PENDING, PaymentSessionStatus.FAILED],
          },
        },
        data: {
          status: PaymentSessionStatus.PAID,
          ...(chargeId.length > 0 ? { webhookEventId: chargeId } : {}),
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

  private async markFailedFromWebhook(event: ModemWebhookEvent): Promise<void> {
    const payload = event.payload;
    const chargeId = payload?.id;
    const clientReference = clientReferenceFromMetadata(payload?.metadata);
    const sessionId =
      typeof payload?.payment_intent_id === 'string'
        ? payload.payment_intent_id
        : undefined;

    if (sessionId === undefined && clientReference === undefined) {
      return;
    }

    const payment = await this.prisma.subscriptionPayment.findFirst({
      where: {
        OR: [
          ...(sessionId !== undefined ? [{ sessionId }] : []),
          ...(clientReference !== undefined ? [{ clientReference }] : []),
        ],
      },
    });
    if (payment === null || payment.status !== PaymentSessionStatus.PENDING) {
      return;
    }

    this.logger.warn(
      { paymentId: payment.id, eventId: chargeId },
      'Modem subscription charge failed',
    );

    try {
      await this.prisma.subscriptionPayment.updateMany({
        where: {
          id: payment.id,
          status: PaymentSessionStatus.PENDING,
        },
        data: {
          status: PaymentSessionStatus.FAILED,
          chargeState: ChargeAttempt.IDLE,
          ...(chargeId !== undefined && chargeId.length > 0
            ? { webhookEventId: chargeId }
            : {}),
        },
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

  private assertWebhookAmount(
    payload: ModemWebhookEvent['payload'],
    payment: { amountCents: number; currency: string },
  ): void {
    const amount = payload?.amount;
    const currency = payload?.currency;
    if (
      amount === undefined ||
      currency === undefined ||
      currency.length === 0
    ) {
      throw new ServiceUnavailableException(
        'Webhook missing amount or currency.',
      );
    }
    if (
      !modemAmountMatches(
        payment.amountCents,
        amount,
        currency,
        payment.currency,
      )
    ) {
      this.logger.error(
        {
          expectedDalasis: centsToDalasis(payment.amountCents),
          gotAmount: amount,
          expectedCurrency: payment.currency,
          gotCurrency: currency,
        },
        'Modem subscription amount/currency mismatch',
      );
      throw new ServiceUnavailableException('Modem amount/currency mismatch.');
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
    chargeState: ChargeAttempt;
    expiresAt: Date;
    amountCents: number;
    currency: string;
    billingInterval: BillingInterval | null;
  }): SubscriptionCheckoutSummary {
    return {
      id: payment.id,
      sessionId: payment.sessionId,
      launchUrl: null,
      status: payment.status,
      chargeState: payment.chargeState,
      expiresAt: payment.expiresAt,
      amountCents: payment.amountCents,
      currency: payment.currency,
      billingInterval: payment.billingInterval ?? BillingInterval.MONTHLY,
      confirming:
        payment.chargeState === ChargeAttempt.UNKNOWN ||
        payment.chargeState === ChargeAttempt.SUBMITTING,
    };
  }
}
