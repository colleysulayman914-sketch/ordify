import { Test } from '@nestjs/testing';
import { APP_CONFIG } from '../../common/config';
import { PrismaService } from '../../common/prisma';
import {
  BookingStatus,
  PaymentSessionStatus,
} from '../../generated/prisma/client';
import { InventoryService } from '../inventory/inventory.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { WhatsAppClient } from '../whatsapp/whatsapp.client';
import { ModemClient } from './modem.client';
import { PaymentsService } from './payments.service';

/** Services paid in full before the booking is confirmed. */
describe('PaymentsService · booking payments', () => {
  const tx = {
    payment: { updateMany: jest.fn() },
    booking: { updateMany: jest.fn() },
  };
  const prisma = {
    payment: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      updateMany: jest.fn(),
    },
    order: { findMany: jest.fn() },
    subscriptionPayment: { findFirst: jest.fn() },
    $transaction: jest.fn(async (fn: (t: typeof tx) => Promise<unknown>) =>
      fn(tx),
    ),
  };
  const whatsapp = {
    sendText: jest.fn().mockResolvedValue({ waMessageId: 'w1' }),
    canSend: jest.fn(() => true),
  };

  const booking = {
    id: 'bk-1',
    startsAt: new Date('2026-12-24T10:00:00Z'),
    service: { name: 'Box braids' },
    customer: { phone: '2207654321' },
    business: {
      id: 'b1',
      name: "Awa's Salon",
      whatsappPhoneNumberId: 'vonage:+1',
    },
  };

  let service: PaymentsService;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.order.findMany.mockResolvedValue([]);
    prisma.subscriptionPayment.findFirst.mockResolvedValue(null);
    const module = await Test.createTestingModule({
      providers: [
        PaymentsService,
        { provide: PrismaService, useValue: prisma },
        { provide: InventoryService, useValue: {} },
        { provide: ModemClient, useValue: {} },
        { provide: WhatsAppClient, useValue: whatsapp },
        { provide: SubscriptionsService, useValue: {} },
        {
          provide: APP_CONFIG,
          useValue: {
            PAYMENT_SESSION_TTL_MINUTES: 30,
            WEB_APP_URL: 'https://ordify.example/',
          },
        },
      ],
    }).compile();
    service = module.get(PaymentsService);
  });

  it('creates one checkout for the full amount, home-visit fee included', async () => {
    prisma.payment.findUnique.mockResolvedValue(null);
    prisma.payment.create.mockImplementation(async ({ data }) => data);

    const summary = await service.createForBooking({
      id: 'bk-1',
      businessId: 'b1',
      priceCents: 150000,
      homeFeeCents: 15000,
      currency: 'GMD',
    });

    const data = prisma.payment.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      bookingId: 'bk-1',
      clientReference: 'bk-1',
      amountCents: 165000,
      status: PaymentSessionStatus.PENDING,
    });
    expect(data.orderId).toBeUndefined();
    expect(summary.launchUrl).toBe(`https://ordify.example/pay/${data.id}`);
    expect(summary.amountCents).toBe(165000);
    // No WhatsApp message: the assistant shares the link in the chat.
    expect(whatsapp.sendText).not.toHaveBeenCalled();
  });

  function paidEvent() {
    return {
      event: 'charge.succeeded',
      payload: {
        id: 'chg-1',
        amount: 1650,
        currency: 'GMD',
        payment_intent_id: 'pi-1',
        metadata: { client_reference: 'bk-1' },
      },
    };
  }

  it('confirms the held booking when the payment arrives', async () => {
    prisma.payment.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({
      id: 'pay-1',
      status: PaymentSessionStatus.PENDING,
      amountCents: 165000,
      currency: 'GMD',
      webhookEventId: null,
      bookingId: 'bk-1',
      booking,
      orderId: null,
      order: null,
    });
    tx.payment.updateMany.mockResolvedValue({ count: 1 });
    tx.booking.updateMany.mockResolvedValue({ count: 1 });

    await service.handleWebhookPayload(paidEvent() as never);

    expect(tx.booking.updateMany).toHaveBeenCalledWith({
      where: { id: 'bk-1', status: BookingStatus.PENDING_PAYMENT },
      data: { status: BookingStatus.CONFIRMED, paidAt: expect.any(Date) },
    });
    expect(whatsapp.sendText.mock.calls[0][0].body).toBe(
      'Thank you, we have received your payment of D1650. Your Box braids on Thu 24 Dec, 10:00 is confirmed. See you then.',
    );
  });

  it('records a late payment for the shop to rebook or refund', async () => {
    prisma.payment.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({
      id: 'pay-1',
      status: PaymentSessionStatus.EXPIRED,
      amountCents: 165000,
      currency: 'GMD',
      webhookEventId: null,
      bookingId: 'bk-1',
      booking,
      orderId: null,
      order: null,
    });
    tx.payment.updateMany
      .mockResolvedValueOnce({ count: 0 }) // not pending any more
      .mockResolvedValueOnce({ count: 1 }); // recorded as paid

    await service.handleWebhookPayload(paidEvent() as never);

    expect(tx.booking.updateMany).not.toHaveBeenCalled();
    expect(whatsapp.sendText.mock.calls[0][0].body).toContain(
      "Someone from Awa's Salon will contact you",
    );
  });

  it('frees the time when the hold runs out unpaid', async () => {
    prisma.payment.findMany.mockResolvedValue([{ id: 'pay-1' }]);
    prisma.payment.findUnique.mockResolvedValue({
      id: 'pay-1',
      status: PaymentSessionStatus.PENDING,
      bookingId: 'bk-1',
      booking,
      orderId: null,
      order: null,
    });
    tx.payment.updateMany.mockResolvedValue({ count: 1 });
    tx.booking.updateMany.mockResolvedValue({ count: 1 });

    await expect(service.expireDuePayments()).resolves.toBe(1);

    expect(tx.booking.updateMany).toHaveBeenCalledWith({
      where: { id: 'bk-1', status: BookingStatus.PENDING_PAYMENT },
      data: {
        status: BookingStatus.CANCELLED,
        cancelReason: 'UNPAID',
        cancelledAt: expect.any(Date),
      },
    });
    expect(whatsapp.sendText.mock.calls[0][0].body).toContain(
      'has been released because payment was not completed',
    );
  });

  it('cancels an unpaid booking payment', async () => {
    prisma.payment.updateMany.mockResolvedValue({ count: 1 });
    await service.cancelForBooking('bk-1');
    expect(prisma.payment.updateMany).toHaveBeenCalledWith({
      where: {
        bookingId: 'bk-1',
        status: {
          in: [PaymentSessionStatus.PENDING, PaymentSessionStatus.FAILED],
        },
      },
      data: { status: PaymentSessionStatus.CANCELLED },
    });
  });
});
