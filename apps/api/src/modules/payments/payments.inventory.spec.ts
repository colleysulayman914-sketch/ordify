import { ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ConflictError } from '../../common/errors';
import { APP_CONFIG } from '../../common/config';
import { PrismaService } from '../../common/prisma';
import { InventoryService } from '../inventory/inventory.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { WhatsAppClient } from '../whatsapp/whatsapp.client';
import { PaymentsService } from './payments.service';
import { WaveClient } from './wave.client';
import {
  OrderStatus,
  PaymentSessionStatus,
  PaymentStatus,
} from '../../generated/prisma/client';

describe('PaymentsService inventory guards', () => {
  const prisma = {
    payment: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
    },
    subscriptionPayment: { findFirst: jest.fn() },
    customer: { findUnique: jest.fn() },
    business: { findUnique: jest.fn() },
    $transaction: jest.fn(),
  };

  const inventory = {
    assertReservedForOrderItems: jest.fn(),
    saleInTx: jest.fn(),
  };

  const wave = {
    createSession: jest.fn(),
  };

  const whatsapp = { sendText: jest.fn() };
  const subscriptions = { handleWebhookPayload: jest.fn() };

  let service: PaymentsService;

  beforeEach(async () => {
    jest.clearAllMocks();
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

  it('createForOrder refuses payment when reserved stock is missing', async () => {
    prisma.payment.findUnique.mockResolvedValue(null);
    inventory.assertReservedForOrderItems.mockRejectedValue(
      new ConflictError(
        'Insufficient reserved stock to collect payment for Widget.',
        {
          productId: 'prod-1',
        },
      ),
    );

    await expect(
      service.createForOrder({
        id: 'ord-1',
        businessId: 'biz-1',
        customerId: 'cust-1',
        totalCents: 1000,
        currency: 'GMD',
        status: OrderStatus.AWAITING_PAYMENT,
        paymentStatus: PaymentStatus.UNPAID,
        items: [{ productId: 'prod-1', quantity: 1 }],
      }),
    ).rejects.toBeInstanceOf(ConflictError);

    expect(wave.createSession).not.toHaveBeenCalled();
  });

  it('markPaidFromWebhook returns 503 when reserved stock is gone', async () => {
    prisma.payment.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({
      id: 'pay-1',
      businessId: 'biz-1',
      orderId: 'ord-1',
      amountCents: 2500,
      currency: 'GMD',
      status: PaymentSessionStatus.PENDING,
      webhookEventId: null,
      order: {
        items: [{ productId: 'prod-1', quantity: 1 }],
        customer: { phone: '2205550000' },
        business: { whatsappPhoneNumberId: null },
      },
    });
    inventory.assertReservedForOrderItems.mockRejectedValue(
      new ConflictError(
        'Insufficient reserved stock to collect payment for Widget.',
        {
          productId: 'prod-1',
        },
      ),
    );

    await expect(
      service.handleWebhookPayload({
        id: 'evt-1',
        type: 'checkout.session.completed',
        data: {
          id: 'cos-1',
          amount: '25.00',
          currency: 'GMD',
          checkout_status: 'complete',
          payment_status: 'succeeded',
          client_reference: 'ord-1',
        },
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
