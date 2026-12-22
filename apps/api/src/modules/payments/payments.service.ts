import {
  BadRequestException,
  forwardRef,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConflictError } from '../../common/errors';
import {
  BookingCancelReason,
  BookingStatus,
  ChargeAttempt,
  OrderStatus,
  PaymentProvider,
  PaymentSessionStatus,
  PaymentStatus,
  Prisma,
} from '../../generated/prisma/client';
import { APP_CONFIG, type AppConfig } from '../../common/config';
import { newId } from '../../common/ids';
import { PrismaService } from '../../common/prisma';
import { formatDateTime } from '../bookings/booking-slots';
import { InventoryService } from '../inventory/inventory.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { SUBSCRIPTION_CLIENT_REF_PREFIX } from '../subscriptions/subscription.types';
import { WhatsAppClient } from '../whatsapp/whatsapp.client';
import {
  ModemChargeRejectedError,
  ModemChargeUnknownError,
  ModemClient,
} from './modem.client';
import {
  centsToDalasis,
  modemAmountMatches,
  verifyModemSignature,
} from './modem.signature';
import type {
  ModemNetwork,
  ModemWebhookEvent,
  PaymentLinkSummary,
  PublicCheckoutView,
} from './modem.types';
import { clientReferenceFromMetadata } from './modem.types';

type OrderWithItems = {
  id: string;
  businessId: string;
  customerId: string;
  totalCents: number;
  currency: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  items: Array<{ productId: string; quantity: number }>;
};

type PaymentWithOrder = {
  id: string;
  businessId: string;
  orderId: string;
  sessionId: string | null;
  amountCents: number;
  currency: string;
  status: PaymentSessionStatus;
  webhookEventId: string | null;
  order: {
    status?: OrderStatus;
    items: Array<{ productId: string; quantity: number }>;
    customer: { phone: string | null };
    business: { whatsappPhoneNumberId: string | null };
  };
};

/** What a booking payment needs to confirm, release or message about it. */
const BOOKING_PAYMENT_INCLUDE = {
  include: {
    service: { select: { name: true } },
    customer: { select: { phone: true } },
    business: { select: { name: true, whatsappPhoneNumberId: true } },
  },
} as const;

type BookingForPayment = {
  id: string;
  startsAt: Date;
  service: { name: string };
  customer: { phone: string | null };
  business: { name: string; whatsappPhoneNumberId: string | null };
};

/** "Thu 24 Dec, 16:00" in Gambia time, for the payment page. */
const CHECKOUT_WHEN = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Africa/Banjul',
});

const TERMINAL_PAYMENT_STATUSES: PaymentSessionStatus[] = [
  PaymentSessionStatus.EXPIRED,
  PaymentSessionStatus.CANCELLED,
  PaymentSessionStatus.FAILED,
];

const OPEN_CHARGE_STATUSES: PaymentSessionStatus[] = [
  PaymentSessionStatus.PENDING,
  PaymentSessionStatus.FAILED,
];

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryService,
    private readonly modem: ModemClient,
    private readonly whatsapp: WhatsAppClient,
    @Inject(forwardRef(() => SubscriptionsService))
    private readonly subscriptions: SubscriptionsService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  assertWebhookSignature(
    rawBody: Buffer,
    signatureHeader: string | undefined,
  ): void {
    const secret = this.config.MODEM_WEBHOOK_SECRET;
    if (secret === undefined || secret.length === 0) {
      throw new ServiceUnavailableException(
        'MODEM_WEBHOOK_SECRET is not configured.',
      );
    }
    if (rawBody.length === 0) {
      throw new BadRequestException('Missing raw request body.');
    }
    if (!verifyModemSignature(rawBody, signatureHeader, secret)) {
      throw new BadRequestException('Invalid Modem Pay signature.');
    }
  }

  /**
   * Ensure a live payment row exists for an awaiting-payment order.
   * The Modem charge happens later, on the Ordify checkout screen.
   */
  async ensurePaymentForOrder(
    order: OrderWithItems,
  ): Promise<PaymentLinkSummary | null> {
    if (order.status !== OrderStatus.AWAITING_PAYMENT) {
      return null;
    }

    const existing = await this.prisma.payment.findUnique({
      where: { orderId: order.id },
    });
    if (existing !== null) {
      return this.toSummary(existing);
    }

    return this.createForOrder(order);
  }

  /**
   * Create the pending payment and an Ordify checkout link.
   * Does not call Modem. One payment row per order.
   */
  async createForOrder(order: OrderWithItems): Promise<PaymentLinkSummary> {
    const existing = await this.prisma.payment.findUnique({
      where: { orderId: order.id },
    });
    if (existing !== null) {
      return this.toSummary(existing);
    }

    if (order.status !== OrderStatus.AWAITING_PAYMENT) {
      throw new BadRequestException(
        'Payment can only be created for orders awaiting payment.',
      );
    }

    await this.inventory.assertReservedForOrderItems(
      order.businessId,
      order.items,
    );

    const customer = await this.prisma.customer.findUnique({
      where: { id: order.customerId },
    });
    const business = await this.prisma.business.findUnique({
      where: { id: order.businessId },
    });

    const ttlMinutes = this.config.PAYMENT_SESSION_TTL_MINUTES;
    const expiresAt = new Date(Date.now() + ttlMinutes * 60_000);
    const paymentId = newId();
    const launchUrl = this.checkoutUrl(paymentId);

    let payment;
    try {
      payment = await this.prisma.$transaction(async (tx) => {
        const created = await tx.payment.create({
          data: {
            id: paymentId,
            businessId: order.businessId,
            orderId: order.id,
            provider: PaymentProvider.MODEM,
            chargeState: ChargeAttempt.IDLE,
            sessionId: null,
            clientReference: order.id,
            launchUrl,
            amountCents: order.totalCents,
            currency: order.currency,
            status: PaymentSessionStatus.PENDING,
            expiresAt,
          },
        });

        await tx.order.update({
          where: { id: order.id },
          data: { paymentStatus: PaymentStatus.PENDING },
        });

        return created;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const raced = await this.prisma.payment.findUnique({
          where: { orderId: order.id },
        });
        if (raced !== null) {
          return this.toSummary(raced);
        }
      }
      throw error;
    }

    await this.notifyPaymentLink({
      business,
      customerPhone: customer?.phone,
      launchUrl: payment.launchUrl,
      orderId: order.id,
      totalCents: order.totalCents,
      currency: order.currency,
    });

    return this.toSummary(payment);
  }

  async getPublicCheckout(paymentId: string): Promise<PublicCheckoutView> {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        business: { select: { name: true } },
        booking: {
          select: { startsAt: true, service: { select: { name: true } } },
        },
        order: { select: { _count: { select: { items: true } } } },
      },
    });
    if (payment === null) {
      throw new NotFoundException('Checkout not found.');
    }
    let purpose: string;
    if (payment.booking !== null) {
      purpose = `${payment.booking.service.name}, ${CHECKOUT_WHEN.format(payment.booking.startsAt)}`;
    } else {
      const items = payment.order?._count.items ?? 0;
      purpose = `Order of ${items} item${items === 1 ? '' : 's'}`;
    }
    return {
      ...this.toPublicCheckout(payment),
      businessName: payment.business.name,
      purpose,
    };
  }

  /**
   * Start one Modem direct charge for this payment.
   * A second call while a charge is in flight or already sent does not call Modem again.
   */
  async chargePayment(
    paymentId: string,
    network: ModemNetwork,
    accountNumber: string,
  ): Promise<PublicCheckoutView> {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
    });
    if (payment === null) {
      throw new NotFoundException('Checkout not found.');
    }
    if (payment.expiresAt <= new Date()) {
      throw new BadRequestException('This checkout has expired.');
    }
    if (
      payment.status === PaymentSessionStatus.PAID ||
      payment.status === PaymentSessionStatus.EXPIRED ||
      payment.status === PaymentSessionStatus.CANCELLED
    ) {
      return this.toPublicCheckout(payment);
    }
    if (!this.canStartCharge(payment.chargeState, payment.status)) {
      return this.toPublicCheckout(payment);
    }

    const claimed = await this.prisma.payment.updateMany({
      where: {
        id: payment.id,
        chargeState: ChargeAttempt.IDLE,
        status: { in: OPEN_CHARGE_STATUSES },
        expiresAt: { gt: new Date() },
      },
      data: {
        chargeState: ChargeAttempt.SUBMITTING,
        status: PaymentSessionStatus.PENDING,
        sessionId: null,
      },
    });
    if (claimed.count === 0) {
      const current = await this.prisma.payment.findUnique({
        where: { id: payment.id },
      });
      if (current === null) {
        throw new NotFoundException('Checkout not found.');
      }
      return this.toPublicCheckout(current);
    }

    try {
      const intent = await this.modem.createDirectCharge({
        amountDalasis: centsToDalasis(payment.amountCents),
        currency: payment.currency,
        network,
        accountNumber,
        clientReference: payment.clientReference,
      });
      const updated = await this.prisma.payment.update({
        where: { id: payment.id },
        data: {
          sessionId: intent.paymentIntentId,
          chargeState: ChargeAttempt.CHARGED,
          checkoutUrl: intent.paymentLink,
          ...(intent.expiresAt !== null
            ? { expiresAt: new Date(intent.expiresAt) }
            : {}),
        },
      });
      return this.toPublicCheckout(updated);
    } catch (error) {
      if (error instanceof ModemChargeRejectedError) {
        await this.prisma.payment.updateMany({
          where: {
            id: payment.id,
            chargeState: ChargeAttempt.SUBMITTING,
          },
          data: {
            chargeState: ChargeAttempt.IDLE,
            status: PaymentSessionStatus.PENDING,
          },
        });
        throw new BadRequestException(
          'Mobile money rejected that number. Check the network and the number (7 digits, without +220).',
        );
      }

      await this.prisma.payment.updateMany({
        where: {
          id: payment.id,
          chargeState: ChargeAttempt.SUBMITTING,
        },
        data: { chargeState: ChargeAttempt.UNKNOWN },
      });
      const current = await this.prisma.payment.findUnique({
        where: { id: payment.id },
      });
      if (current === null) {
        throw new ServiceUnavailableException(
          'Payment is being confirmed. Do not pay again.',
        );
      }
      if (!(error instanceof ModemChargeUnknownError)) {
        this.logger.error(
          {
            paymentId: payment.id,
            err: error instanceof Error ? error.message : String(error),
          },
          'Modem charge ended in an unknown state',
        );
      }
      return this.toPublicCheckout(current);
    }
  }

  async handleWebhookPayload(event: ModemWebhookEvent): Promise<void> {
    const eventName = event.event;
    if (eventName.length === 0) {
      return;
    }

    const payload = event.payload;
    const clientReference = clientReferenceFromMetadata(payload?.metadata);
    const paymentIntentId =
      typeof payload?.payment_intent_id === 'string' &&
      payload.payment_intent_id.length > 0
        ? payload.payment_intent_id
        : undefined;

    if (
      clientReference !== undefined &&
      clientReference.startsWith(SUBSCRIPTION_CLIENT_REF_PREFIX)
    ) {
      await this.subscriptions.handleWebhookPayload(event);
      return;
    }

    if (paymentIntentId !== undefined) {
      const subscriptionPayment =
        await this.prisma.subscriptionPayment.findFirst({
          where: { sessionId: paymentIntentId },
        });
      if (subscriptionPayment !== null) {
        await this.subscriptions.handleWebhookPayload(event);
        return;
      }
    }

    if (eventName === 'charge.succeeded') {
      const chargeId = payload?.id;
      if (chargeId === undefined || chargeId.length === 0) {
        throw new ServiceUnavailableException('Charge event missing id.');
      }
      const already = await this.prisma.payment.findFirst({
        where: { webhookEventId: chargeId },
      });
      if (already !== null) {
        return;
      }
      await this.markPaidFromWebhook(event);
      return;
    }

    if (
      eventName === 'charge.failed' ||
      eventName === 'charge.cancelled' ||
      eventName === 'payment_intent.cancelled'
    ) {
      await this.markFailedFromWebhook(event);
      return;
    }

    this.logger.debug({ event: eventName }, 'Ignoring Modem webhook event');
  }

  /** Expire overdue payments locally. A later charge.succeeded can still settle. */
  async expireDuePayments(): Promise<number> {
    let count = 0;
    count += await this.expireDuePaymentSessions();
    count += await this.expireOrphanOrders();
    return count;
  }

  private async expireDuePaymentSessions(): Promise<number> {
    const due = await this.prisma.payment.findMany({
      where: {
        status: {
          in: [PaymentSessionStatus.PENDING, PaymentSessionStatus.FAILED],
        },
        expiresAt: { lt: new Date() },
      },
      orderBy: { expiresAt: 'asc' },
      take: 50,
    });

    let count = 0;
    for (const row of due) {
      try {
        const released = await this.releasePayment(
          row.id,
          PaymentSessionStatus.EXPIRED,
          undefined,
        );
        if (released) {
          count += 1;
        }
      } catch (error) {
        this.logger.error(
          {
            paymentId: row.id,
            err: error instanceof Error ? error.message : String(error),
          },
          'Failed to expire payment',
        );
      }
    }
    return count;
  }

  private async expireOrphanOrders(): Promise<number> {
    const cutoff = new Date(
      Date.now() - this.config.PAYMENT_SESSION_TTL_MINUTES * 60_000,
    );
    const orphans = await this.prisma.order.findMany({
      where: {
        status: OrderStatus.AWAITING_PAYMENT,
        paymentStatus: { in: [PaymentStatus.UNPAID, PaymentStatus.PENDING] },
        payment: { is: null },
        createdAt: { lt: cutoff },
      },
      include: { items: true },
      take: 50,
    });

    let count = 0;
    for (const order of orphans) {
      try {
        const released = await this.releaseOrphanOrder(order);
        if (released) {
          count += 1;
        }
      } catch (error) {
        this.logger.error(
          {
            orderId: order.id,
            err: error instanceof Error ? error.message : String(error),
          },
          'Failed to expire orphan order',
        );
      }
    }
    return count;
  }

  private async releaseOrphanOrder(order: {
    id: string;
    businessId: string;
    items: Array<{ productId: string; quantity: number }>;
  }): Promise<boolean> {
    let claimed = false;
    await this.prisma.$transaction(async (tx) => {
      const result = await tx.order.updateMany({
        where: {
          id: order.id,
          status: OrderStatus.AWAITING_PAYMENT,
        },
        data: {
          status: OrderStatus.CANCELLED,
          paymentStatus: PaymentStatus.CANCELLED,
        },
      });
      if (result.count === 0) {
        return;
      }
      claimed = true;

      for (const item of order.items) {
        const product = await tx.product.findFirst({
          where: { id: item.productId, businessId: order.businessId },
          include: { inventory: true },
        });
        if (product?.inventory === null || product?.inventory === undefined) {
          throw new BadRequestException(
            `Inventory missing for product ${item.productId}`,
          );
        }
        await this.inventory.releaseInTx(
          tx,
          product.inventory.id,
          item.quantity,
        );
      }
    });
    return claimed;
  }

  private async markPaidFromWebhook(event: ModemWebhookEvent): Promise<void> {
    const payload = event.payload;
    const chargeId = payload?.id ?? '';
    const clientReference = clientReferenceFromMetadata(payload?.metadata);
    const sessionId =
      typeof payload?.payment_intent_id === 'string'
        ? payload.payment_intent_id
        : undefined;

    const payment = await this.prisma.payment.findFirst({
      where:
        clientReference !== undefined
          ? {
              OR: [
                ...(sessionId !== undefined ? [{ sessionId }] : []),
                { clientReference },
              ],
            }
          : { sessionId: sessionId ?? '' },
      include: {
        order: { include: { items: true, customer: true, business: true } },
        booking: BOOKING_PAYMENT_INCLUDE,
      },
    });

    if (payment === null) {
      this.logger.warn(
        { sessionId, clientReference },
        'Payment not found for Modem webhook',
      );
      throw new ServiceUnavailableException(
        'Payment record not found; retry later.',
      );
    }

    if (payment.status === PaymentSessionStatus.PAID) {
      if (payment.webhookEventId === null && chargeId.length > 0) {
        await this.prisma.payment.update({
          where: { id: payment.id },
          data: { webhookEventId: chargeId },
        });
      }
      return;
    }

    this.assertWebhookAmount(payload, payment);

    // A service booking: confirm it now that it is paid in full.
    if (payment.booking !== null && payment.booking !== undefined) {
      await this.settleBookingPayment(payment.id, payment.booking, chargeId);
      return;
    }

    if (payment.order === null || payment.orderId === null) {
      this.logger.error(
        { paymentId: payment.id },
        'Paid payment has neither an order nor a booking',
      );
      return;
    }
    const orderPayment: PaymentWithOrder = {
      ...payment,
      orderId: payment.orderId,
      order: payment.order,
    };

    const awaiting =
      orderPayment.order.status === undefined ||
      orderPayment.order.status === OrderStatus.AWAITING_PAYMENT;
    const fulfillment = awaiting ? 'reserved' : 'available';

    try {
      if (fulfillment === 'reserved') {
        await this.inventory.assertReservedForOrderItems(
          orderPayment.businessId,
          orderPayment.order.items,
        );
      } else {
        await this.inventory.assertAvailableForOrderItems(
          orderPayment.businessId,
          orderPayment.order.items,
        );
      }
    } catch (error) {
      if (error instanceof ConflictError) {
        this.logger.error(
          {
            paymentId: orderPayment.id,
            orderId: orderPayment.orderId,
            err: error.message,
          },
          'Payment received but stock cannot be sold',
        );
        await this.applyPaidUnfulfilled(orderPayment, chargeId);
        return;
      }
      throw error;
    }

    const claimed = await this.applyPaid(orderPayment, chargeId, fulfillment);
    if (claimed) {
      await this.notifyCustomer({
        business: payment.order.business,
        customerPhone: payment.order.customer.phone,
        body: `Payment received. Your order ${orderPayment.orderId} is confirmed. Thank you for shopping with us.`,
      });
    }
  }

  // ─── Service bookings paid in full ─────────────────────────────────────

  /**
   * Hold-and-pay for a service booking: one pending payment row and an
   * Ordify checkout link for the full amount (service + any home-visit fee).
   * No WhatsApp message here; the assistant shares the link in the chat.
   */
  async createForBooking(booking: {
    id: string;
    businessId: string;
    priceCents: number;
    homeFeeCents: number;
    currency: string;
  }): Promise<PaymentLinkSummary> {
    const existing = await this.prisma.payment.findUnique({
      where: { bookingId: booking.id },
    });
    if (existing !== null) return this.toSummary(existing);

    const paymentId = newId();
    const payment = await this.prisma.payment.create({
      data: {
        id: paymentId,
        businessId: booking.businessId,
        bookingId: booking.id,
        provider: PaymentProvider.MODEM,
        chargeState: ChargeAttempt.IDLE,
        sessionId: null,
        clientReference: booking.id,
        launchUrl: this.checkoutUrl(paymentId),
        amountCents: booking.priceCents + booking.homeFeeCents,
        currency: booking.currency,
        status: PaymentSessionStatus.PENDING,
        expiresAt: new Date(
          Date.now() + this.config.PAYMENT_SESSION_TTL_MINUTES * 60_000,
        ),
      },
    });
    return this.toSummary(payment);
  }

  /** The customer or shop cancelled a booking that was still unpaid. */
  async cancelForBooking(bookingId: string): Promise<void> {
    await this.prisma.payment.updateMany({
      where: {
        bookingId,
        status: {
          in: [PaymentSessionStatus.PENDING, PaymentSessionStatus.FAILED],
        },
      },
      data: { status: PaymentSessionStatus.CANCELLED },
    });
  }

  /**
   * Payment arrived for a booking. Normally confirms the held booking. If
   * the hold had already run out, the money is recorded but the time may
   * have gone to someone else, so the shop has to rebook or refund.
   */
  private async settleBookingPayment(
    paymentId: string,
    booking: BookingForPayment,
    chargeId: string,
  ): Promise<void> {
    // Set inside the transaction callback, so widen it for the checks after.
    let outcome = 'none' as 'confirmed' | 'late' | 'none';
    await this.prisma.$transaction(async (tx) => {
      const live = await tx.payment.updateMany({
        where: {
          id: paymentId,
          status: {
            in: [PaymentSessionStatus.PENDING, PaymentSessionStatus.FAILED],
          },
        },
        data: {
          status: PaymentSessionStatus.PAID,
          ...(chargeId.length > 0 ? { webhookEventId: chargeId } : {}),
        },
      });
      if (live.count > 0) {
        const held = await tx.booking.updateMany({
          where: { id: booking.id, status: BookingStatus.PENDING_PAYMENT },
          data: { status: BookingStatus.CONFIRMED, paidAt: new Date() },
        });
        outcome = held.count > 0 ? 'confirmed' : 'late';
        return;
      }
      const late = await tx.payment.updateMany({
        where: { id: paymentId, status: { in: TERMINAL_PAYMENT_STATUSES } },
        data: {
          status: PaymentSessionStatus.PAID,
          ...(chargeId.length > 0 ? { webhookEventId: chargeId } : {}),
        },
      });
      if (late.count > 0) outcome = 'late';
    });

    const when = formatDateTime(booking.startsAt).replace('T', ' at ');
    if (outcome === 'confirmed') {
      await this.notifyCustomer({
        business: booking.business,
        customerPhone: booking.customer.phone,
        body: `Payment received. Your ${booking.service.name} booking on ${when} is confirmed. Thank you.`,
      });
    } else if (outcome === 'late') {
      this.logger.error(
        { paymentId, bookingId: booking.id },
        'Booking paid after its hold ran out; needs rebooking or a refund',
      );
      await this.notifyCustomer({
        business: booking.business,
        customerPhone: booking.customer.phone,
        body: `We received your payment, but the time held for your ${booking.service.name} booking on ${when} had already run out. Someone from ${booking.business.name} will contact you to arrange a new time or a refund.`,
      });
    }
  }

  private async markFailedFromWebhook(event: ModemWebhookEvent): Promise<void> {
    const payload = event.payload;
    const chargeId = payload?.id;
    const clientReference = clientReferenceFromMetadata(payload?.metadata);
    const sessionId =
      typeof payload?.payment_intent_id === 'string'
        ? payload.payment_intent_id
        : undefined;

    const payment = await this.prisma.payment.findFirst({
      where:
        clientReference !== undefined
          ? {
              OR: [
                ...(sessionId !== undefined ? [{ sessionId }] : []),
                { clientReference },
              ],
            }
          : sessionId !== undefined
            ? { sessionId }
            : { id: '00000000-0000-0000-0000-000000000000' },
    });
    if (payment === null || payment.status !== PaymentSessionStatus.PENDING) {
      return;
    }

    this.logger.warn(
      { paymentId: payment.id, eventId: chargeId },
      'Modem charge failed; stock stays reserved until expiry or a successful charge',
    );

    try {
      await this.prisma.payment.updateMany({
        where: {
          id: payment.id,
          status: PaymentSessionStatus.PENDING,
        },
        data: {
          status: PaymentSessionStatus.FAILED,
          chargeState: ChargeAttempt.IDLE,
          ...(chargeId !== undefined && chargeId.length > 0
            ? { webhookEventId: chargeId }
            : {}),
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return;
      }
      throw error;
    }

    if (payment.bookingId !== null && payment.bookingId !== undefined) {
      const booking = await this.prisma.booking.findUnique({
        where: { id: payment.bookingId },
        ...BOOKING_PAYMENT_INCLUDE,
      });
      if (booking !== null) {
        await this.notifyCustomer({
          business: booking.business,
          customerPhone: booking.customer.phone,
          body: `Payment did not go through. Your ${booking.service.name} time is still held for now. Open your payment link to try again.`,
        });
      }
      return;
    }

    const order =
      payment.orderId === null
        ? null
        : await this.prisma.order.findUnique({
            where: { id: payment.orderId },
            include: { customer: true, business: true },
          });
    if (order !== null) {
      await this.notifyCustomer({
        business: order.business,
        customerPhone: order.customer.phone,
        body: `Payment did not go through. Your order is still waiting. Open your checkout link to try again, or wait for it to expire.`,
      });
    }
  }

  private async applyPaid(
    payment: PaymentWithOrder,
    webhookEventId: string | undefined,
    fulfillment: 'reserved' | 'available',
  ): Promise<boolean> {
    let claimed = false;
    await this.prisma.$transaction(async (tx) => {
      const fromStatuses =
        fulfillment === 'reserved'
          ? [PaymentSessionStatus.PENDING, PaymentSessionStatus.FAILED]
          : TERMINAL_PAYMENT_STATUSES;

      const result = await tx.payment.updateMany({
        where: {
          id: payment.id,
          status: { in: fromStatuses },
        },
        data: {
          status: PaymentSessionStatus.PAID,
          ...(webhookEventId !== undefined && webhookEventId.length > 0
            ? { webhookEventId }
            : {}),
        },
      });
      if (result.count === 0) {
        return;
      }
      claimed = true;

      await tx.order.update({
        where: { id: payment.orderId },
        data: {
          status: OrderStatus.PAID,
          paymentStatus: PaymentStatus.PAID,
        },
      });

      for (const item of payment.order.items) {
        const product = await tx.product.findFirst({
          where: { id: item.productId, businessId: payment.businessId },
          include: { inventory: true },
        });
        if (product?.inventory === null || product?.inventory === undefined) {
          throw new BadRequestException(
            `Inventory missing for product ${item.productId}`,
          );
        }
        if (fulfillment === 'reserved') {
          await this.inventory.saleInTx(
            tx,
            product.inventory.id,
            item.quantity,
          );
        } else {
          await this.inventory.soldFromAvailableInTx(
            tx,
            product.inventory.id,
            item.quantity,
          );
        }
      }
    });
    return claimed;
  }

  private async applyPaidUnfulfilled(
    payment: PaymentWithOrder,
    webhookEventId: string,
  ): Promise<boolean> {
    let claimed = false;
    await this.prisma.$transaction(async (tx) => {
      const result = await tx.payment.updateMany({
        where: {
          id: payment.id,
          status: {
            in: [
              PaymentSessionStatus.PENDING,
              PaymentSessionStatus.FAILED,
              PaymentSessionStatus.EXPIRED,
              PaymentSessionStatus.CANCELLED,
            ],
          },
        },
        data: {
          status: PaymentSessionStatus.PAID,
          ...(webhookEventId.length > 0 ? { webhookEventId } : {}),
        },
      });
      if (result.count === 0) {
        return;
      }
      claimed = true;
      await tx.order.update({
        where: { id: payment.orderId },
        data: {
          status: OrderStatus.DISPUTED,
          paymentStatus: PaymentStatus.PAID,
        },
      });
    });
    if (claimed) {
      this.logger.error(
        { paymentId: payment.id, orderId: payment.orderId },
        'Stored a paid order that needs a manual refund or fulfillment',
      );
    }
    return claimed;
  }

  private async releasePayment(
    paymentId: string,
    nextStatus:
      | typeof PaymentSessionStatus.EXPIRED
      | typeof PaymentSessionStatus.CANCELLED
      | typeof PaymentSessionStatus.FAILED,
    webhookEventId: string | undefined,
  ): Promise<boolean> {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        order: { include: { items: true, customer: true, business: true } },
        booking: BOOKING_PAYMENT_INCLUDE,
      },
    });
    if (
      payment === null ||
      (payment.status !== PaymentSessionStatus.PENDING &&
        payment.status !== PaymentSessionStatus.FAILED)
    ) {
      return false;
    }

    // A held booking that was never paid: free the time again.
    if (payment.booking !== null && payment.booking !== undefined) {
      const booking = payment.booking;
      let released = false;
      await this.prisma.$transaction(async (tx) => {
        const result = await tx.payment.updateMany({
          where: {
            id: payment.id,
            status: {
              in: [PaymentSessionStatus.PENDING, PaymentSessionStatus.FAILED],
            },
          },
          data: {
            status: nextStatus,
            ...(webhookEventId !== undefined ? { webhookEventId } : {}),
          },
        });
        if (result.count === 0) return;
        released = true;
        await tx.booking.updateMany({
          where: { id: booking.id, status: BookingStatus.PENDING_PAYMENT },
          data: {
            status: BookingStatus.CANCELLED,
            cancelReason: BookingCancelReason.UNPAID,
            cancelledAt: new Date(),
          },
        });
      });
      if (released && nextStatus === PaymentSessionStatus.EXPIRED) {
        const when = formatDateTime(booking.startsAt).replace('T', ' at ');
        await this.notifyCustomer({
          business: booking.business,
          customerPhone: booking.customer.phone,
          body: `The time held for your ${booking.service.name} booking on ${when} has been released because payment was not completed. Message us here to book again.`,
        });
      }
      return released;
    }

    if (payment.order === null || payment.orderId === null) return false;
    const order = payment.order;
    const orderId = payment.orderId;

    let claimed = false;
    await this.prisma.$transaction(async (tx) => {
      const result = await tx.payment.updateMany({
        where: {
          id: payment.id,
          status: {
            in: [PaymentSessionStatus.PENDING, PaymentSessionStatus.FAILED],
          },
        },
        data: {
          status: nextStatus,
          ...(webhookEventId !== undefined ? { webhookEventId } : {}),
        },
      });
      if (result.count === 0) {
        return;
      }
      claimed = true;

      await tx.order.update({
        where: { id: orderId },
        data: {
          status: OrderStatus.CANCELLED,
          paymentStatus: PaymentStatus.CANCELLED,
        },
      });

      for (const item of order.items) {
        const product = await tx.product.findFirst({
          where: { id: item.productId, businessId: payment.businessId },
          include: { inventory: true },
        });
        if (product?.inventory === null || product?.inventory === undefined) {
          throw new BadRequestException(
            `Inventory missing for product ${item.productId}`,
          );
        }
        await this.inventory.releaseInTx(
          tx,
          product.inventory.id,
          item.quantity,
        );
      }
    });

    if (claimed) {
      await this.notifyCustomer({
        business: order.business,
        customerPhone: order.customer.phone,
        body: `Payment window closed for order ${orderId}. Reserved items were released. You can checkout again anytime.`,
      });
    }

    return claimed;
  }

  private assertWebhookAmount(
    payload: ModemWebhookEvent['payload'],
    payment: { amountCents: number; currency: string },
  ): void {
    const amount = payload?.amount;
    const currency = payload?.currency;
    if (
      amount === undefined ||
      currency === undefined ||
      currency.length === 0
    ) {
      throw new ServiceUnavailableException(
        'Webhook missing amount or currency.',
      );
    }
    if (
      !modemAmountMatches(
        payment.amountCents,
        amount,
        currency,
        payment.currency,
      )
    ) {
      this.logger.error(
        {
          expectedDalasis: centsToDalasis(payment.amountCents),
          gotAmount: amount,
          expectedCurrency: payment.currency,
          gotCurrency: currency,
        },
        'Modem amount/currency mismatch; refusing to mark paid',
      );
      throw new ServiceUnavailableException('Modem amount/currency mismatch.');
    }
  }

  private canStartCharge(
    chargeState: ChargeAttempt,
    status: PaymentSessionStatus,
  ): boolean {
    if (chargeState !== ChargeAttempt.IDLE) {
      return false;
    }
    return OPEN_CHARGE_STATUSES.includes(status);
  }

  private checkoutUrl(paymentId: string): string {
    const base = this.config.WEB_APP_URL.replace(/\/$/, '');
    return `${base}/pay/${paymentId}`;
  }

  private async notifyPaymentLink(input: {
    business: { whatsappPhoneNumberId: string | null } | null;
    customerPhone: string | undefined | null;
    launchUrl: string | null;
    orderId: string;
    totalCents: number;
    currency: string;
  }): Promise<void> {
    if (input.launchUrl === null) {
      return;
    }
    const dalasis = centsToDalasis(input.totalCents);
    const total = Number.isInteger(dalasis)
      ? String(dalasis)
      : dalasis.toFixed(2);
    await this.notifyCustomer({
      business: input.business,
      customerPhone: input.customerPhone,
      body: [
        `Your order is ready for payment.`,
        `Order: ${input.orderId}`,
        `Total: ${total} ${input.currency}`,
        `Pay here: ${input.launchUrl}`,
      ].join('\n'),
    });
  }

  private async notifyCustomer(input: {
    business: { whatsappPhoneNumberId: string | null } | null | undefined;
    customerPhone: string | undefined | null;
    body: string;
  }): Promise<void> {
    const phoneNumberId = input.business?.whatsappPhoneNumberId;
    const phone = input.customerPhone;
    if (
      phoneNumberId === undefined ||
      phoneNumberId === null ||
      phoneNumberId.length === 0 ||
      phone === undefined ||
      phone === null ||
      phone.length === 0
    ) {
      return;
    }
    if (!this.whatsapp.canSend(phoneNumberId)) {
      return;
    }

    try {
      await this.whatsapp.sendText({
        phoneNumberId,
        to: phone.replace(/\D/g, ''),
        body: input.body,
      });
    } catch (error) {
      this.logger.warn(
        {
          err: error instanceof Error ? error.message : String(error),
        },
        'Failed to send WhatsApp payment notification',
      );
    }
  }

  private toSummary(payment: {
    id: string;
    sessionId: string | null;
    launchUrl: string | null;
    status: PaymentSessionStatus;
    expiresAt: Date;
    amountCents: number;
    currency: string;
  }): PaymentLinkSummary {
    const now = new Date();
    const isLive =
      (payment.status === PaymentSessionStatus.PENDING ||
        payment.status === PaymentSessionStatus.FAILED) &&
      payment.expiresAt > now;

    return {
      id: payment.id,
      sessionId: payment.sessionId,
      launchUrl: isLive ? payment.launchUrl : null,
      status: payment.status,
      expiresAt: payment.expiresAt,
      amountCents: payment.amountCents,
      currency: payment.currency,
    };
  }

  private toPublicCheckout(payment: {
    id: string;
    amountCents: number;
    currency: string;
    status: PaymentSessionStatus;
    chargeState: ChargeAttempt;
    expiresAt: Date;
    checkoutUrl?: string | null;
  }): PublicCheckoutView {
    return {
      id: payment.id,
      amountCents: payment.amountCents,
      amountDalasis: centsToDalasis(payment.amountCents),
      currency: payment.currency,
      status: payment.status,
      chargeState: payment.chargeState,
      expiresAt: payment.expiresAt,
      confirming:
        payment.chargeState === ChargeAttempt.UNKNOWN ||
        payment.chargeState === ChargeAttempt.SUBMITTING,
      // Only while the sent charge is still open.
      checkoutUrl:
        payment.chargeState === ChargeAttempt.CHARGED &&
        payment.status === PaymentSessionStatus.PENDING
          ? (payment.checkoutUrl ?? null)
          : null,
    };
  }
}
