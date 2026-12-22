import { Test } from '@nestjs/testing';
import { APP_CONFIG } from '../../common/config';
import { PrismaService } from '../../common/prisma';
import { InventoryService } from '../inventory/inventory.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { WhatsAppClient } from '../whatsapp/whatsapp.client';
import {
  ChargeAttempt,
  PaymentSessionStatus,
} from '../../generated/prisma/client';
import { ModemChargeUnknownError, ModemClient } from './modem.client';
import { PaymentsService } from './payments.service';

describe('PaymentsService charge safety', () => {
  const future = new Date(Date.now() + 60_000);
  const prisma = {
    payment: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    subscriptionPayment: { findFirst: jest.fn() },
    order: { findUnique: jest.fn() },
    $transaction: jest.fn(),
  };
  const modem = { createDirectCharge: jest.fn() };
  const inventory = {
    assertReservedForOrderItems: jest.fn(),
    assertAvailableForOrderItems: jest.fn(),
    saleInTx: jest.fn(),
    soldFromAvailableInTx: jest.fn(),
  };
  let service: PaymentsService;

  const idle = {
    id: 'pay-1',
    amountCents: 2500,
    currency: 'GMD',
    status: PaymentSessionStatus.PENDING,
    chargeState: ChargeAttempt.IDLE,
    expiresAt: future,
    clientReference: 'ord-1',
    sessionId: null,
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        PaymentsService,
        { provide: PrismaService, useValue: prisma },
        { provide: InventoryService, useValue: inventory },
        { provide: ModemClient, useValue: modem },
        {
          provide: WhatsAppClient,
          useValue: { sendText: jest.fn(), canSend: jest.fn(() => false) },
        },
        {
          provide: SubscriptionsService,
          useValue: { handleWebhookPayload: jest.fn() },
        },
        {
          provide: APP_CONFIG,
          useValue: {
            WEB_APP_URL: 'http://localhost:3001',
            MODEM_WEBHOOK_SECRET: 'secret',
            WHATSAPP_ACCESS_TOKEN: undefined,
            PAYMENT_SESSION_TTL_MINUTES: 30,
          },
        },
      ],
    }).compile();
    service = module.get(PaymentsService);
  });

  it('sends dalasis once and ignores a second submit', async () => {
    prisma.payment.findUnique.mockResolvedValueOnce(idle);
    prisma.payment.updateMany.mockResolvedValue({ count: 1 });
    modem.createDirectCharge.mockResolvedValue({
      paymentIntentId: 'mpi-1',
      expiresAt: null,
    });
    prisma.payment.update.mockResolvedValue({
      ...idle,
      chargeState: ChargeAttempt.CHARGED,
      sessionId: 'mpi-1',
    });

    const first = await service.chargePayment('pay-1', 'qmoney', '700000001');
    expect(modem.createDirectCharge).toHaveBeenCalledWith(
      expect.objectContaining({
        amountDalasis: 25,
        accountNumber: '700000001',
      }),
    );
    expect(first.chargeState).toBe(ChargeAttempt.CHARGED);

    prisma.payment.findUnique.mockResolvedValue({
      ...idle,
      chargeState: ChargeAttempt.CHARGED,
      sessionId: 'mpi-1',
    });
    await service.chargePayment('pay-1', 'qmoney', '700000001');
    expect(modem.createDirectCharge).toHaveBeenCalledTimes(1);
  });

  it("keeps Modem Pay's payment page and shows it while the charge is open", async () => {
    const link = 'https://checkout.modempay.com/pay/abc';
    prisma.payment.findUnique.mockResolvedValueOnce(idle);
    prisma.payment.updateMany.mockResolvedValue({ count: 1 });
    modem.createDirectCharge.mockResolvedValue({
      paymentIntentId: 'mpi-2',
      expiresAt: null,
      paymentLink: link,
    });
    prisma.payment.update.mockImplementation(async ({ data }) => ({
      ...idle,
      ...data,
    }));

    const sent = await service.chargePayment('pay-1', 'wave', '7654321');
    expect(prisma.payment.update.mock.calls[0][0].data.checkoutUrl).toBe(link);
    expect(sent.checkoutUrl).toBe(link);

    // Once paid (or back to idle after a failure) the link is no longer offered.
    prisma.payment.findUnique.mockResolvedValueOnce({
      ...idle,
      status: PaymentSessionStatus.PAID,
      chargeState: ChargeAttempt.CHARGED,
      checkoutUrl: link,
      business: { name: 'Shop' },
      booking: null,
      order: { _count: { items: 2 } },
    });
    const paid = await service.getPublicCheckout('pay-1');
    expect(paid.checkoutUrl).toBeNull();
    expect(paid).toMatchObject({
      businessName: 'Shop',
      purpose: 'Order of 2 items',
    });
  });

  it('does not charge again after a network timeout', async () => {
    prisma.payment.findUnique
      .mockResolvedValueOnce(idle)
      .mockResolvedValueOnce({
        ...idle,
        chargeState: ChargeAttempt.UNKNOWN,
      });
    prisma.payment.updateMany.mockResolvedValue({ count: 1 });
    modem.createDirectCharge.mockRejectedValue(new ModemChargeUnknownError());

    const confirming = await service.chargePayment(
      'pay-1',
      'wave',
      '700000001',
    );
    expect(confirming.confirming).toBe(true);
    expect(prisma.payment.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { chargeState: ChargeAttempt.UNKNOWN },
      }),
    );

    prisma.payment.findUnique.mockResolvedValue({
      ...idle,
      chargeState: ChargeAttempt.UNKNOWN,
    });
    await service.chargePayment('pay-1', 'wave', '700000001');
    expect(modem.createDirectCharge).toHaveBeenCalledTimes(1);
  });

  it('settles a webhook that arrives before the intent id is stored', async () => {
    prisma.subscriptionPayment.findFirst.mockResolvedValue(null);
    prisma.payment.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({
      id: 'pay-1',
      businessId: 'biz-1',
      orderId: 'ord-1',
      sessionId: null,
      amountCents: 2500,
      currency: 'GMD',
      status: PaymentSessionStatus.PENDING,
      webhookEventId: null,
      order: {
        status: 'AWAITING_PAYMENT',
        items: [{ productId: 'prod-1', quantity: 1 }],
        customer: { phone: null },
        business: { whatsappPhoneNumberId: null },
      },
    });
    inventory.assertReservedForOrderItems.mockResolvedValue(undefined);
    prisma.payment.updateMany = jest.fn();
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    prisma.$transaction.mockImplementation(
      async (fn: (tx: unknown) => Promise<void>) => {
        await fn({
          payment: { updateMany },
          order: { update: jest.fn() },
          product: {
            findFirst: jest
              .fn()
              .mockResolvedValue({ inventory: { id: 'inv-1' } }),
          },
        });
      },
    );

    await service.handleWebhookPayload({
      event: 'charge.succeeded',
      payload: {
        id: 'chg-1',
        amount: 25,
        currency: 'GMD',
        metadata: { client_reference: 'ord-1' },
      },
    });

    expect(updateMany).toHaveBeenCalled();
    expect(inventory.saleInTx).toHaveBeenCalled();
  });

  it('ignores a failure event after the payment is already paid', async () => {
    prisma.payment.findFirst.mockResolvedValue({
      id: 'pay-1',
      status: PaymentSessionStatus.PAID,
      orderId: 'ord-1',
    });

    await service.handleWebhookPayload({
      event: 'charge.failed',
      payload: {
        id: 'chg-fail',
        payment_intent_id: 'mpi-1',
        metadata: { client_reference: 'ord-1' },
      },
    });

    expect(prisma.payment.updateMany).not.toHaveBeenCalled();
  });
});
