import { Test } from '@nestjs/testing';
import { APP_CONFIG } from '../../common/config';
import { PrismaService } from '../../common/prisma';
import { InventoryService } from '../inventory/inventory.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { WhatsAppClient } from '../whatsapp/whatsapp.client';
import { PaymentsService } from './payments.service';
import { WaveClient } from './wave.client';
import { PaymentSessionStatus } from '../../generated/prisma/client';

describe('PaymentsService.expireDuePayments', () => {
  const prisma = {
    payment: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
    order: {
      findMany: jest.fn(),
      updateMany: jest.fn(),
    },
    product: {
      findFirst: jest.fn(),
    },
    subscriptionPayment: { findFirst: jest.fn() },
    $transaction: jest.fn(),
  };

  const inventory = {
    releaseInTx: jest.fn(),
    saleInTx: jest.fn(),
  };

  const wave = {
    getSession: jest.fn(),
    expireSession: jest.fn(),
  };

  const whatsapp = {
    sendText: jest.fn(),
  };

  const subscriptions = { handleWebhookPayload: jest.fn() };

  let service: PaymentsService;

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
            WHATSAPP_ACCESS_TOKEN: undefined,
          },
        },
      ],
    }).compile();
    service = module.get(PaymentsService);
  });

  it('expires overdue pending payments DB-first and releases stock', async () => {
    prisma.payment.findMany.mockResolvedValue([
      { id: 'pay-1', sessionId: 'cos-1' },
    ]);
    prisma.payment.findUnique.mockResolvedValue({
      id: 'pay-1',
      orderId: 'ord-1',
      businessId: 'biz-1',
      sessionId: 'cos-1',
      amountCents: 2500,
      currency: 'GMD',
      status: PaymentSessionStatus.PENDING,
      order: {
        items: [{ productId: 'prod-1', quantity: 2 }],
        customer: { phone: '2205550000' },
        business: { whatsappPhoneNumberId: null },
      },
    });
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
    expect(wave.getSession).toHaveBeenCalledWith('cos-1');
    expect(inventory.releaseInTx).toHaveBeenCalled();
    expect(wave.expireSession).toHaveBeenCalledWith('cos-1');
  });

  it('queries due payments ordered by expiresAt asc', async () => {
    prisma.payment.findMany.mockResolvedValue([]);
    await service.expireDuePayments();
    expect(prisma.payment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: { expiresAt: 'asc' },
      }),
    );
  });
});
