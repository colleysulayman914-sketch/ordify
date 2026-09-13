import { ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { APP_CONFIG } from '../../common/config';
import { PrismaService } from '../../common/prisma';
import { WaveClient } from '../payments/wave.client';
import {
  BillingInterval,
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

  const wave = {
    createSession: jest.fn(),
  };

  const config = {
    SUBSCRIPTION_PRICE_CENTS: 99900,
    SUBSCRIPTION_ANNUAL_PRICE_CENTS: 1198800,
    SUBSCRIPTION_CURRENCY: 'GMD',
    SUBSCRIPTION_TRIAL_DAYS: 7,
    SUBSCRIPTION_PERIOD_DAYS: 30,
    SUBSCRIPTION_ANNUAL_PERIOD_DAYS: 365,
    SUBSCRIPTION_CHECKOUT_TTL_MINUTES: 60,
    WAVE_SUCCESS_URL: undefined,
    WAVE_ERROR_URL: undefined,
  };

  let service: SubscriptionsService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        SubscriptionsService,
        { provide: PrismaService, useValue: prisma },
        { provide: WaveClient, useValue: wave },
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
        id: 'evt-1',
        type: 'checkout.session.completed',
        data: {
          id: 'cos-1',
          amount: '1.00',
          currency: 'GMD',
          checkout_status: 'complete',
          payment_status: 'succeeded',
          client_reference: 'sub:sp-1',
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
});
