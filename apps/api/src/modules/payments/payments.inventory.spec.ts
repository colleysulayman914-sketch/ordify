import { Test } from '@nestjs/testing';
import { ConflictError } from '../../common/errors';
import { APP_CONFIG } from '../../common/config';
import { PrismaService } from '../../common/prisma';
import { InventoryService } from '../inventory/inventory.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { WhatsAppClient } from '../whatsapp/whatsapp.client';
import { PaymentsService } from './payments.service';
import { ModemClient } from './modem.client';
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

  const modem = {
    createDirectCharge: jest.fn(),
  };

  const whatsapp = { sendText: jest.fn(), canSend: jest.fn(() => false) };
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
        { provide: ModemClient, useValue: modem },
        { provide: WhatsAppClient, useValue: whatsapp },
        { provide: SubscriptionsService, useValue: subscriptions },
        {
          provide: APP_CONFIG,
          useValue: {
            PAYMENT_SESSION_TTL_MINUTES: 30,
            MODEM_WEBHOOK_SECRET: 'secret',
            WEB_APP_URL: 'http://localhost:3001',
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

    expect(modem.createDirectCharge).not.toHaveBeenCalled();
  });

  it('stores a paid order that needs attention when reserved stock is gone', async () => {
    prisma.payment.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({
      id: 'pay-1',
      businessId: 'biz-1',
      orderId: 'ord-1',
      amountCents: 2500,
      currency: 'GMD',
      status: PaymentSessionStatus.PENDING,
      webhookEventId: null,
      order: {
        status: OrderStatus.AWAITING_PAYMENT,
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
    const orderUpdate = jest.fn();
    prisma.$transaction.mockImplementation(
      async (fn: (tx: unknown) => Promise<void>) => {
        await fn({
          payment: {
            updateMany: jest.fn().mockResolvedValue({ count: 1 }),
          },
          order: { update: orderUpdate },
        });
      },
    );

    await service.handleWebhookPayload({
      event: 'charge.succeeded',
      payload: {
        id: 'evt-1',
        amount: 25,
        currency: 'GMD',
        payment_intent_id: 'cos-1',
        metadata: { client_reference: 'ord-1' },
      },
    });

    expect(orderUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: OrderStatus.DISPUTED }),
      }),
    );
  });
});
