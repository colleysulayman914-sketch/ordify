import { ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { APP_CONFIG } from '../../common/config';
import { PrismaService } from '../../common/prisma';
import { InventoryService } from '../inventory/inventory.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { WhatsAppClient } from '../whatsapp/whatsapp.client';
import { PaymentsService } from './payments.service';
import { WaveClient } from './wave.client';
import { PaymentSessionStatus } from '../../generated/prisma/client';

describe('PaymentsService webhook and expire hardening', () => {
  const prisma = {
    payment: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    order: {
      findMany: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    product: { findFirst: jest.fn() },
    subscriptionPayment: { findFirst: jest.fn() },
    $transaction: jest.fn(),
  };

  const subscriptions = {
    handleWebhookPayload: jest.fn(),
  };

  const inventory = {
    assertReservedForOrderItems: jest.fn(),
    assertAvailableForOrderItems: jest.fn(),
    saleInTx: jest.fn(),
    soldFromAvailableInTx: jest.fn(),
    releaseInTx: jest.fn(),
  };

  const wave = {
    getSession: jest.fn(),
    expireSession: jest.fn(),
  };

  const whatsapp = { sendText: jest.fn() };

  let service: PaymentsService;

  const pendingPayment = {
    id: 'pay-1',
    businessId: 'biz-1',
    orderId: 'ord-1',
    sessionId: 'cos-1',
    amountCents: 2500,
    currency: 'GMD',
    status: PaymentSessionStatus.PENDING,
    webhookEventId: null,
    order: {
      items: [{ productId: 'prod-1', quantity: 1 }],
      customer: { phone: '2205550000' },
      business: { whatsappPhoneNumberId: 'wa-1' },
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.order.findMany.mockResolvedValue([]);
    prisma.subscriptionPayment.findFirst.mockResolvedValue(null);
    const module = await Test.createTestingModule({
      providers: [
        PaymentsService,
        { provide: PrismaService, useValue: prisma },
        { provide: InventoryService, useValue: inventory },
        { provide: WaveClient, useValue: wave },
        { provide: WhatsAppClient, useValue: whatsapp },
        { provide: SubscriptionsService, useValue: subscriptions },
        {
          provide: APP_CONFIG,
          useValue: {
            PAYMENT_SESSION_TTL_MINUTES: 30,
            WAVE_WEBHOOK_SECRET: 'secret',
            WHATSAPP_ACCESS_TOKEN: 'token',
          },
        },
      ],
    }).compile();
    service = module.get(PaymentsService);
  });

  it('throws 503 on amount mismatch', async () => {
    prisma.payment.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(pendingPayment);

    await expect(
      service.handleWebhookPayload({
        id: 'evt-1',
        type: 'checkout.session.completed',
        data: {
          id: 'cos-1',
          amount: '99.00',
          currency: 'GMD',
          checkout_status: 'complete',
          payment_status: 'succeeded',
        },
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);

    expect(inventory.assertReservedForOrderItems).not.toHaveBeenCalled();
    expect(whatsapp.sendText).not.toHaveBeenCalled();
  });

  it('throws 503 when amount is missing', async () => {
    prisma.payment.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(pendingPayment);

    await expect(
      service.handleWebhookPayload({
        id: 'evt-2',
        type: 'checkout.session.completed',
        data: {
          id: 'cos-1',
          currency: 'GMD',
          checkout_status: 'complete',
          payment_status: 'succeeded',
        },
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('does not notify when applyPaid claim fails', async () => {
    prisma.payment.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(pendingPayment);
    inventory.assertReservedForOrderItems.mockResolvedValue(undefined);
    prisma.$transaction.mockImplementation(
      async (fn: (tx: unknown) => Promise<void>) => {
        const tx = {
          payment: {
            updateMany: jest.fn().mockResolvedValue({ count: 0 }),
          },
          order: { update: jest.fn() },
          product: { findFirst: jest.fn() },
        };
        await fn(tx);
      },
    );

    await service.handleWebhookPayload({
      id: 'evt-3',
      type: 'checkout.session.completed',
      data: {
        id: 'cos-1',
        amount: '25.00',
        currency: 'GMD',
        checkout_status: 'complete',
        payment_status: 'succeeded',
      },
    });

    expect(whatsapp.sendText).not.toHaveBeenCalled();
  });

  it('applyPaid notifies when claim succeeds', async () => {
    prisma.payment.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(pendingPayment);
    inventory.assertReservedForOrderItems.mockResolvedValue(undefined);
    prisma.$transaction.mockImplementation(
      async (fn: (tx: unknown) => Promise<void>) => {
        const tx = {
          payment: {
            updateMany: jest.fn().mockResolvedValue({ count: 1 }),
          },
          order: { update: jest.fn() },
          product: {
            findFirst: jest.fn().mockResolvedValue({
              inventory: { id: 'inv-1' },
            }),
          },
        };
        await fn(tx);
      },
    );

    await service.handleWebhookPayload({
      id: 'evt-4',
      type: 'checkout.session.completed',
      data: {
        id: 'cos-1',
        amount: '25.00',
        currency: 'GMD',
        checkout_status: 'complete',
        payment_status: 'succeeded',
      },
    });

    expect(whatsapp.sendText).toHaveBeenCalled();
  });

  it('expire pre-poll marks paid when Wave session succeeded', async () => {
    prisma.payment.findMany.mockResolvedValue([{ id: 'pay-1' }]);
    prisma.payment.findUnique.mockResolvedValue(pendingPayment);
    wave.getSession.mockResolvedValue({
      id: 'cos-1',
      amount: '25.00',
      currency: 'GMD',
      checkout_status: 'complete',
      payment_status: 'succeeded',
      wave_launch_url: 'https://pay.wave.com/c/cos-1',
    });
    prisma.$transaction.mockImplementation(
      async (fn: (tx: unknown) => Promise<void>) => {
        const tx = {
          payment: {
            updateMany: jest.fn().mockResolvedValue({ count: 1 }),
          },
          order: { update: jest.fn() },
          product: {
            findFirst: jest.fn().mockResolvedValue({
              inventory: { id: 'inv-1' },
            }),
          },
        };
        await fn(tx);
      },
    );

    const count = await service.expireDuePayments();
    expect(count).toBe(1);
    expect(wave.expireSession).not.toHaveBeenCalled();
    expect(inventory.releaseInTx).not.toHaveBeenCalled();
  });

  it('DB-first expire releases then calls Wave expireSession', async () => {
    prisma.payment.findMany.mockResolvedValue([{ id: 'pay-1' }]);
    prisma.payment.findUnique.mockResolvedValue(pendingPayment);
    wave.getSession.mockResolvedValue({
      id: 'cos-1',
      amount: '25.00',
      currency: 'GMD',
      checkout_status: 'open',
      payment_status: 'pending',
      wave_launch_url: 'https://pay.wave.com/c/cos-1',
    });
    prisma.$transaction.mockImplementation(
      async (fn: (tx: unknown) => Promise<void>) => {
        const tx = {
          payment: {
            updateMany: jest.fn().mockResolvedValue({ count: 1 }),
          },
          order: { update: jest.fn() },
          product: {
            findFirst: jest.fn().mockResolvedValue({
              inventory: { id: 'inv-1' },
            }),
          },
        };
        await fn(tx);
      },
    );

    const count = await service.expireDuePayments();
    expect(count).toBe(1);
    expect(inventory.releaseInTx).toHaveBeenCalled();
    expect(wave.expireSession).toHaveBeenCalledWith('cos-1');
  });

  it('does not notify on release when claim fails', async () => {
    prisma.payment.findMany.mockResolvedValue([{ id: 'pay-1' }]);
    prisma.payment.findUnique.mockResolvedValue(pendingPayment);
    wave.getSession.mockResolvedValue({
      id: 'cos-1',
      amount: '25.00',
      currency: 'GMD',
      checkout_status: 'open',
      payment_status: 'pending',
      wave_launch_url: 'https://pay.wave.com/c/cos-1',
    });
    prisma.$transaction.mockImplementation(
      async (fn: (tx: unknown) => Promise<void>) => {
        const tx = {
          payment: {
            updateMany: jest.fn().mockResolvedValue({ count: 0 }),
          },
          order: { update: jest.fn() },
          product: { findFirst: jest.fn() },
        };
        await fn(tx);
      },
    );

    await service.expireDuePayments();
    expect(whatsapp.sendText).not.toHaveBeenCalled();
  });
});
