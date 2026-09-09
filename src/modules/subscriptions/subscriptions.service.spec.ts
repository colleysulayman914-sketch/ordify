import { ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { APP_CONFIG } from '../../common/config';
import { PrismaService } from '../../common/prisma';
import { WaveClient } from '../payments/wave.client';
import {
  PaymentSessionStatus,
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

  let service: SubscriptionsService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        SubscriptionsService,
        { provide: PrismaService, useValue: prisma },
        { provide: WaveClient, useValue: wave },
        {
          provide: APP_CONFIG,
          useValue: {
            SUBSCRIPTION_PRICE_CENTS: 99900,
            SUBSCRIPTION_CURRENCY: 'GMD',
            SUBSCRIPTION_PERIOD_DAYS: 30,
            SUBSCRIPTION_CHECKOUT_TTL_MINUTES: 60,
            WAVE_SUCCESS_URL: undefined,
            WAVE_ERROR_URL: undefined,
          },
        },
      ],
    }).compile();
    service = module.get(SubscriptionsService);
  });

  it('isActive returns true for active subscription', async () => {
    prisma.businessSubscription.findUnique.mockResolvedValue({
      status: SubscriptionStatus.ACTIVE,
      currentPeriodEnd: new Date(Date.now() + 86_400_000),
    });
    await expect(service.isActive('biz-1')).resolves.toBe(true);
  });

  it('isActive returns false when expired', async () => {
    prisma.businessSubscription.findUnique.mockResolvedValue({
      status: SubscriptionStatus.EXPIRED,
      currentPeriodEnd: new Date(Date.now() - 86_400_000),
    });
    await expect(service.isActive('biz-1')).resolves.toBe(false);
  });

  it('throws 503 on subscription webhook amount mismatch', async () => {
    prisma.subscriptionPayment.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'sp-1',
        amountCents: 99900,
        currency: 'GMD',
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

  it('expireDueSubscriptions marks overdue active subscriptions expired', async () => {
    prisma.businessSubscription.findMany.mockResolvedValue([{ id: 'sub-1' }]);
    prisma.businessSubscription.updateMany.mockResolvedValue({ count: 1 });

    const count = await service.expireDueSubscriptions();
    expect(count).toBe(1);
  });
});
