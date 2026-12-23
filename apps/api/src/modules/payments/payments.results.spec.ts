import { ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { APP_CONFIG } from '../../common/config';
import { PrismaService } from '../../common/prisma';
import {
  ChargeAttempt,
  PaymentSessionStatus,
} from '../../generated/prisma/client';
import { InventoryService } from '../inventory/inventory.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { WhatsAppClient } from '../whatsapp/whatsapp.client';
import { ModemClient } from './modem.client';
import { callbackSigningKey, signModemWebhook } from './modem.signature';
import { PaymentsService } from './payments.service';

/** Paid or failed, even when Modem Pay's webhook never arrives. */
describe('PaymentsService · payment results', () => {
  const prisma = {
    payment: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      updateMany: jest.fn(),
    },
    booking: { findUnique: jest.fn() },
    order: { findUnique: jest.fn() },
    customer: { findUnique: jest.fn() },
    conversation: { findFirst: jest.fn() },
    message: { create: jest.fn() },
    subscriptionPayment: { findFirst: jest.fn() },
    $transaction: jest.fn(),
  };
  const modem = {
    createDirectCharge: jest.fn(),
    verifyIntent: jest.fn(),
    cancelIntent: jest.fn(),
  };
  const whatsapp = {
    sendText: jest.fn().mockResolvedValue({ waMessageId: 'wa-1' }),
    canSend: jest.fn(() => true),
  };

  const charged = {
    id: 'pay-1',
    businessId: 'b1',
    bookingId: 'bk-1',
    orderId: null,
    amountCents: 40000,
    currency: 'GMD',
    status: PaymentSessionStatus.PENDING,
    chargeState: ChargeAttempt.CHARGED,
    sessionId: 'mpi-1',
    intentSecret: 'is-1',
    checkoutUrl: 'https://pay.wave.com/c/x',
    clientReference: 'bk-1',
    launchUrl: 'https://ordify.example/pay/pay-1',
    // Tomorrow, so the hold is still running whenever this test runs.
    expiresAt: new Date(
      `${new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10)}T16:18:00Z`,
    ),
    business: { name: "Awa's Salon" },
    booking: null,
    order: null,
  };

  let service: PaymentsService;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.subscriptionPayment.findFirst.mockResolvedValue(null);
    const module = await Test.createTestingModule({
      providers: [
        PaymentsService,
        { provide: PrismaService, useValue: prisma },
        { provide: InventoryService, useValue: {} },
        { provide: ModemClient, useValue: modem },
        { provide: WhatsAppClient, useValue: whatsapp },
        { provide: SubscriptionsService, useValue: {} },
        {
          provide: APP_CONFIG,
          useValue: {
            PAYMENT_SESSION_TTL_MINUTES: 30,
            WEB_APP_URL: 'https://ordify.example',
            RENDER_EXTERNAL_URL: 'https://api.example',
            MODEM_SECRET_KEY: 'sk_live_abc',
            MODEM_WEBHOOK_SECRET: undefined,
          },
        },
      ],
    }).compile();
    service = module.get(PaymentsService);
  });

  it('accepts per-payment callbacks signed with our secret key', () => {
    const raw = Buffer.from('{"event":"charge.succeeded"}');
    const good = signModemWebhook(raw, callbackSigningKey('sk_live_abc'));
    expect(() => service.assertWebhookSignature(raw, good)).not.toThrow();
    expect(() =>
      service.assertWebhookSignature(raw, signModemWebhook(raw, 'other')),
    ).toThrow('Invalid Modem Pay signature.');
  });

  it('sends the customer back to our page and events to our webhook', async () => {
    prisma.payment.findUnique.mockResolvedValue({
      ...charged,
      chargeState: ChargeAttempt.IDLE,
      sessionId: null,
    });
    prisma.payment.updateMany.mockResolvedValue({ count: 1 });
    modem.createDirectCharge.mockResolvedValue({
      paymentIntentId: 'mpi-2',
      expiresAt: null,
      paymentLink: 'https://pay.wave.com/c/y',
      intentSecret: 'is-2',
    });
    const update = jest.fn(async ({ data }) => ({ ...charged, ...data }));
    Object.assign(prisma.payment, { update });

    await service.chargePayment('pay-1', 'wave', '7654321');

    expect(modem.createDirectCharge).toHaveBeenCalledWith(
      expect.objectContaining({
        returnUrl: 'https://ordify.example/pay/pay-1',
        callbackUrl: 'https://api.example/v1/payments/modem/webhook',
      }),
    );
    expect(update.mock.calls[0][0].data.intentSecret).toBe('is-2');
  });

  it('asks Modem Pay for the result and applies a payment', async () => {
    prisma.payment.findUnique.mockResolvedValue(charged);
    modem.verifyIntent.mockResolvedValue({
      status: 'successful',
      amount: 400,
      currency: 'GMD',
      transactionId: 'txn-1',
    });
    const apply = jest
      .spyOn(service, 'handleWebhookPayload')
      .mockResolvedValue(undefined);

    await service.getPublicCheckout('pay-1');

    expect(modem.verifyIntent).toHaveBeenCalledWith('is-1');
    expect(apply).toHaveBeenCalledWith({
      event: 'charge.succeeded',
      payload: {
        id: 'txn-1',
        amount: 400,
        currency: 'GMD',
        payment_intent_id: 'mpi-1',
        metadata: { client_reference: 'bk-1' },
      },
    });

    // Polled again straight away: Modem Pay is not asked twice.
    await service.getPublicCheckout('pay-1');
    expect(modem.verifyIntent).toHaveBeenCalledTimes(1);
  });

  it('treats a failed charge as failed, so the customer can try again', async () => {
    prisma.payment.findUnique.mockResolvedValue(charged);
    modem.verifyIntent.mockResolvedValue({
      status: 'failed',
      amount: 400,
      currency: 'GMD',
      transactionId: undefined,
    });
    const apply = jest
      .spyOn(service, 'handleWebhookPayload')
      .mockResolvedValue(undefined);

    await service.getPublicCheckout('pay-1');

    expect(apply).toHaveBeenCalledWith({
      event: 'charge.failed',
      payload: {
        payment_intent_id: 'mpi-1',
        metadata: { client_reference: 'bk-1' },
      },
    });
  });

  it('tells the customer a failed payment can be retried, and saves it in the chat', async () => {
    prisma.payment.findFirst.mockResolvedValue(charged);
    prisma.payment.updateMany.mockResolvedValue({ count: 1 });
    prisma.booking.findUnique.mockResolvedValue({
      id: 'bk-1',
      startsAt: new Date('2026-12-24T16:00:00Z'),
      service: { name: 'Wash and blow-dry' },
      customer: { phone: '2207654321' },
      business: {
        id: 'b1',
        name: "Awa's Salon",
        whatsappPhoneNumberId: 'vonage:+1',
      },
    });
    prisma.customer.findUnique.mockResolvedValue({ id: 'c1' });
    prisma.conversation.findFirst.mockResolvedValue({ id: 'conv-1' });

    await service.handleWebhookPayload({
      event: 'charge.failed',
      payload: {
        payment_intent_id: 'mpi-1',
        metadata: { client_reference: 'bk-1' },
      },
    });

    const body = whatsapp.sendText.mock.calls[0][0].body as string;
    expect(body).toContain('Your payment of D400 did not go through');
    expect(body).toContain('still held until 16:18');
    expect(body).toContain('https://ordify.example/pay/pay-1');
    expect(prisma.message.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        conversationId: 'conv-1',
        direction: 'OUTBOUND',
        body,
      }),
    });
  });

  it('ignores a failure for an attempt the customer already replaced', async () => {
    prisma.payment.findFirst.mockResolvedValue({ ...charged, sessionId: null });

    await service.handleWebhookPayload({
      event: 'payment_intent.cancelled',
      payload: {
        payment_intent_id: 'mpi-old',
        metadata: { client_reference: 'bk-1' },
      },
    });

    expect(prisma.payment.updateMany).not.toHaveBeenCalled();
    expect(whatsapp.sendText).not.toHaveBeenCalled();
  });

  it('pays another way: cancels the open attempt, then starts over', async () => {
    prisma.payment.findUnique.mockResolvedValue(charged);
    modem.verifyIntent.mockResolvedValue({
      status: 'requires_payment_method',
      amount: 400,
      currency: 'GMD',
      transactionId: undefined,
    });
    modem.cancelIntent.mockResolvedValue(true);
    prisma.payment.updateMany.mockResolvedValue({ count: 1 });

    await service.restartCharge('pay-1');

    expect(modem.cancelIntent).toHaveBeenCalledWith('mpi-1');
    expect(prisma.payment.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'pay-1',
        status: PaymentSessionStatus.PENDING,
        chargeState: ChargeAttempt.CHARGED,
      },
      data: {
        chargeState: ChargeAttempt.IDLE,
        sessionId: null,
        checkoutUrl: null,
        intentSecret: null,
      },
    });
  });

  it('keeps the attempt when Modem Pay will not cancel it', async () => {
    prisma.payment.findUnique.mockResolvedValue(charged);
    modem.verifyIntent.mockResolvedValue(null);
    modem.cancelIntent.mockResolvedValue(false);

    await expect(service.restartCharge('pay-1')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(prisma.payment.updateMany).not.toHaveBeenCalled();
  });
});
