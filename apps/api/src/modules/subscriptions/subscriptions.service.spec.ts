import { ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { APP_CONFIG } from '../../common/config';
import { PrismaService } from '../../common/prisma';
import { ModemClient } from '../payments/modem.client';
import {
  BillingInterval,
  ChargeAttempt,
  PaymentSessionStatus,
  SubscriptionPlanTier,
  SubscriptionStatus,
} from '../../generated/prisma/client';
import { SubscriptionsService } from './subscriptions.service';

describe('SubscriptionsService', () => {
  const prisma = {
    businessSubscription: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      updateMany: jest.fn(),
      create: jest.fn(),
    },
    subscriptionPayment: {
      findFirst: jest.fn(),
      create: jest.fn(),
      updateMany: jest.fn(),
      update: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const modem = {
    createDirectCharge: jest.fn(),
  };

  const config = {
    SUBSCRIPTION_PRICE_CENTS: 99900,
    SUBSCRIPTION_ANNUAL_PRICE_CENTS: 1198800,
    SUBSCRIPTION_CURRENCY: 'GMD',
    SUBSCRIPTION_TRIAL_DAYS: 7,
    SUBSCRIPTION_PERIOD_DAYS: 30,
    SUBSCRIPTION_ANNUAL_PERIOD_DAYS: 365,
    SUBSCRIPTION_CHECKOUT_TTL_MINUTES: 60,
  };

  let service: SubscriptionsService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        SubscriptionsService,
        { provide: PrismaService, useValue: prisma },
        { provide: ModemClient, useValue: modem },
        { provide: APP_CONFIG, useValue: config },
      ],
    }).compile();
    service = module.get(SubscriptionsService);
  });

  it('isActive returns true for paid Business subscription', async () => {
    prisma.businessSubscription.findUnique.mockResolvedValue({
      status: SubscriptionStatus.ACTIVE,
      planTier: SubscriptionPlanTier.BUSINESS,
      billingInterval: BillingInterval.MONTHLY,
      amountCents: 99900,
      currency: 'GMD',
      trialEndsAt: null,
      currentPeriodStart: new Date(),
      currentPeriodEnd: new Date(Date.now() + 86_400_000),
    });
    await expect(service.isActive('biz-1')).resolves.toBe(true);
  });

  it('isActive returns true during Starter trial', async () => {
    prisma.businessSubscription.findUnique.mockResolvedValue({
      status: SubscriptionStatus.TRIALING,
      planTier: SubscriptionPlanTier.STARTER,
      billingInterval: null,
      amountCents: 0,
      currency: 'GMD',
      trialEndsAt: new Date(Date.now() + 86_400_000),
      currentPeriodStart: new Date(),
      currentPeriodEnd: new Date(Date.now() + 86_400_000),
    });
    await expect(service.isActive('biz-1')).resolves.toBe(true);
  });

  it('isActive returns false when trial expired', async () => {
    prisma.businessSubscription.findUnique.mockResolvedValue({
      status: SubscriptionStatus.EXPIRED,
      planTier: SubscriptionPlanTier.STARTER,
      billingInterval: null,
      amountCents: 0,
      currency: 'GMD',
      trialEndsAt: new Date(Date.now() - 86_400_000),
      currentPeriodStart: new Date(Date.now() - 604_800_000),
      currentPeriodEnd: new Date(Date.now() - 86_400_000),
    });
    await expect(service.isActive('biz-1')).resolves.toBe(false);
  });

  it('summarize marks onTrial during active trial', () => {
    const summary = service.summarize({
      status: SubscriptionStatus.TRIALING,
      planTier: SubscriptionPlanTier.STARTER,
      billingInterval: null,
      amountCents: 0,
      currency: 'GMD',
      trialEndsAt: new Date(Date.now() + 86_400_000),
      currentPeriodStart: new Date(),
      currentPeriodEnd: new Date(Date.now() + 86_400_000),
    });
    expect(summary.active).toBe(true);
    expect(summary.onTrial).toBe(true);
    expect(summary.checkoutRequired).toBe(false);
  });

  it('gives platform admins an active Business plan without checkout', () => {
    const summary = service.platformAdminSummary();
    expect(summary.status).toBe(SubscriptionStatus.ACTIVE);
    expect(summary.planTier).toBe(SubscriptionPlanTier.BUSINESS);
    expect(summary.active).toBe(true);
    expect(summary.onTrial).toBe(false);
    expect(summary.checkoutRequired).toBe(false);
    expect(summary.amountCents).toBe(0);
  });

  it('throws 503 on subscription webhook amount mismatch', async () => {
    prisma.subscriptionPayment.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'sp-1',
        amountCents: 99900,
        currency: 'GMD',
        billingInterval: BillingInterval.MONTHLY,
        status: PaymentSessionStatus.PENDING,
        subscriptionId: 'sub-1',
        webhookEventId: null,
        subscription: { id: 'sub-1' },
      });

    await expect(
      service.handleWebhookPayload({
        event: 'charge.succeeded',
        payload: {
          id: 'evt-1',
          amount: 1,
          currency: 'GMD',
          payment_intent_id: 'cos-1',
          metadata: { client_reference: 'sub:sp-1' },
        },
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('expireDueSubscriptions marks overdue active and trialing subscriptions expired', async () => {
    prisma.businessSubscription.findMany.mockResolvedValue([
      { id: 'sub-1', status: SubscriptionStatus.ACTIVE },
      { id: 'sub-2', status: SubscriptionStatus.TRIALING },
    ]);
    prisma.businessSubscription.updateMany.mockResolvedValue({ count: 1 });

    const count = await service.expireDueSubscriptions();
    expect(count).toBe(2);
    expect(prisma.businessSubscription.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: expect.arrayContaining([
            expect.objectContaining({ status: SubscriptionStatus.ACTIVE }),
            expect.objectContaining({ status: SubscriptionStatus.TRIALING }),
          ]),
        }),
      }),
    );
  });

  it('charges 999 dalasis once and skips a second charge while waiting', async () => {
    prisma.businessSubscription.findUnique.mockResolvedValue({
      id: 'sub-1',
      status: SubscriptionStatus.EXPIRED,
      planTier: SubscriptionPlanTier.STARTER,
      billingInterval: null,
      amountCents: 0,
      currency: 'GMD',
      trialEndsAt: new Date(Date.now() - 1000),
      currentPeriodStart: null,
      currentPeriodEnd: new Date(Date.now() - 1000),
    });
    prisma.subscriptionPayment.findFirst.mockResolvedValueOnce(null);
    prisma.subscriptionPayment.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => data,
    );
    prisma.subscriptionPayment.updateMany.mockResolvedValue({ count: 1 });
    prisma.subscriptionPayment.update.mockImplementation(
      async ({
        data,
      }: {
        data: { sessionId: string; chargeState: string };
      }) => ({
        id: 'sp-1',
        sessionId: data.sessionId,
        launchUrl: null,
        status: PaymentSessionStatus.PENDING,
        chargeState: data.chargeState,
        expiresAt: new Date(Date.now() + 60_000),
        amountCents: 99900,
        currency: 'GMD',
        billingInterval: BillingInterval.MONTHLY,
        clientReference: 'sub:sp-1',
      }),
    );
    modem.createDirectCharge.mockResolvedValue({
      paymentIntentId: 'mpi-1',
      expiresAt: null,
    });

    const checkout = await service.createCheckout(
      'biz-1',
      BillingInterval.MONTHLY,
      'wave',
      '700000001',
    );
    expect(modem.createDirectCharge).toHaveBeenCalledWith(
      expect.objectContaining({
        amountDalasis: 999,
        currency: 'GMD',
        network: 'wave',
        accountNumber: '700000001',
      }),
    );
    expect(checkout.chargeState).toBe(ChargeAttempt.CHARGED);
    expect(checkout.launchUrl).toBeNull();

    modem.createDirectCharge.mockClear();
    prisma.subscriptionPayment.findFirst.mockResolvedValue({
      id: 'sp-1',
      status: PaymentSessionStatus.PENDING,
      chargeState: ChargeAttempt.CHARGED,
      billingInterval: BillingInterval.MONTHLY,
      expiresAt: new Date(Date.now() + 60_000),
      amountCents: 99900,
      currency: 'GMD',
      sessionId: 'mpi-1',
      launchUrl: null,
      clientReference: 'sub:sp-1',
    });

    await service.createCheckout(
      'biz-1',
      BillingInterval.MONTHLY,
      'wave',
      '7000002',
    );
    expect(modem.createDirectCharge).not.toHaveBeenCalled();
  });
});
