import {
  BadRequestException,
  forwardRef,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConflictError } from '../../common/errors';
import {
  OrderStatus,
  PaymentSessionStatus,
  PaymentStatus,
  Prisma,
} from '../../generated/prisma/client';
import { APP_CONFIG, type AppConfig } from '../../common/config';
import { newId } from '../../common/ids';
import { PrismaService } from '../../common/prisma';
import { InventoryService } from '../inventory/inventory.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { SUBSCRIPTION_CLIENT_REF_PREFIX } from '../subscriptions/subscription.types';
import { WhatsAppClient } from '../whatsapp/whatsapp.client';
import { WaveClient } from './wave.client';
import {
  formatWaveAmount,
  parseWaveAmountToCents,
  toE164Mobile,
  verifyWaveSignature,
} from './wave.signature';
import type {
  PaymentLinkSummary,
  WaveCheckoutSession,
  WaveWebhookPayload,
} from './wave.types';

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
    items: Array<{ productId: string; quantity: number }>;
    customer: { phone: string | null };
    business: { whatsappPhoneNumberId: string | null };
  };
};

const TERMINAL_PAYMENT_STATUSES: PaymentSessionStatus[] = [
  PaymentSessionStatus.EXPIRED,
  PaymentSessionStatus.CANCELLED,
  PaymentSessionStatus.FAILED,
];

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryService,
    private readonly wave: WaveClient,
    private readonly whatsapp: WhatsAppClient,
    @Inject(forwardRef(() => SubscriptionsService))
    private readonly subscriptions: SubscriptionsService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  assertWebhookSignature(
    rawBody: Buffer,
    signatureHeader: string | undefined,
  ): void {
    const secret = this.config.WAVE_WEBHOOK_SECRET;
    if (secret === undefined || secret.length === 0) {
      throw new ServiceUnavailableException(
        'WAVE_WEBHOOK_SECRET is not configured.',
      );
    }
    if (rawBody.length === 0) {
      throw new BadRequestException('Missing raw request body.');
    }
    if (!verifyWaveSignature(rawBody, signatureHeader, secret)) {
      throw new BadRequestException('Invalid Wave signature.');
    }
  }

  /**
   * Ensure a live payment link exists for an awaiting-payment order.
   * Idempotent replays create a session when none exists yet.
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
   * Create a Wave checkout session for an awaiting-payment order.
   * Idempotent if a payment row already exists for the order.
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
    const amount = formatWaveAmount(order.totalCents, order.currency);
    const mobile =
      customer?.phone !== undefined ? toE164Mobile(customer.phone) : undefined;

    const session = await this.wave.createSession({
      amount,
      currency: order.currency,
      clientReference: order.id,
      ...(this.config.WAVE_SUCCESS_URL !== undefined
        ? { successUrl: this.config.WAVE_SUCCESS_URL }
        : {}),
      ...(this.config.WAVE_ERROR_URL !== undefined
        ? { errorUrl: this.config.WAVE_ERROR_URL }
        : {}),
      ...(mobile !== undefined ? { restrictPayerMobile: mobile } : {}),
    });

    const sessionExpires =
      session.when_expires !== undefined &&
      session.when_expires !== null &&
      session.when_expires.length > 0
        ? new Date(session.when_expires)
        : expiresAt;

    let payment;
    try {
      payment = await this.prisma.$transaction(async (tx) => {
        const created = await tx.payment.create({
          data: {
            id: newId(),
            businessId: order.businessId,
            orderId: order.id,
            sessionId: session.id,
            clientReference: order.id,
            launchUrl: session.wave_launch_url,
            amountCents: order.totalCents,
            currency: order.currency,
            status: PaymentSessionStatus.PENDING,
            expiresAt: sessionExpires,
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

  async handleWebhookPayload(payload: WaveWebhookPayload): Promise<void> {
    if (payload.id.length === 0 || payload.type.length === 0) {
      return;
    }

    const clientReference =
      typeof payload.data.client_reference === 'string'
        ? payload.data.client_reference
        : undefined;

    if (
      clientReference !== undefined &&
      clientReference.startsWith(SUBSCRIPTION_CLIENT_REF_PREFIX)
    ) {
      const alreadySub = await this.prisma.subscriptionPayment.findFirst({
        where: { webhookEventId: payload.id },
      });
      if (alreadySub !== null) {
        return;
      }
      await this.subscriptions.handleWebhookPayload(payload);
      return;
    }

    const already = await this.prisma.payment.findFirst({
      where: { webhookEventId: payload.id },
    });
    if (already !== null) {
      return;
    }

    switch (payload.type) {
      case 'checkout.session.completed':
        await this.markPaidFromWebhook(payload);
        break;
      case 'checkout.session.payment_failed':
        await this.markFailedFromWebhook(payload);
        break;
      default:
        this.logger.debug({ type: payload.type }, 'Ignoring Wave webhook type');
    }
  }

  /** Expire overdue PENDING payments and orphan reservations (FR-13). */
  async expireDuePayments(): Promise<number> {
    let count = 0;
    count += await this.expireDuePaymentSessions();
    count += await this.expireOrphanOrders();
    return count;
  }

  private async expireDuePaymentSessions(): Promise<number> {
    const due = await this.prisma.payment.findMany({
      where: {
        status: PaymentSessionStatus.PENDING,
        expiresAt: { lt: new Date() },
      },
      orderBy: { expiresAt: 'asc' },
      take: 50,
    });

    let count = 0;
    for (const row of due) {
      try {
        const payment = await this.prisma.payment.findUnique({
          where: { id: row.id },
          include: {
            order: { include: { items: true, customer: true, business: true } },
          },
        });
        if (
          payment === null ||
          payment.status !== PaymentSessionStatus.PENDING
        ) {
          continue;
        }

        if (payment.sessionId !== null) {
          try {
            const session = await this.wave.getSession(payment.sessionId);
            if (this.isWaveSessionPaid(session)) {
              this.assertSessionAmount(session, payment);
              const claimed = await this.applyPaid(
                payment,
                undefined,
                'reserved',
              );
              if (claimed) {
                count += 1;
              }
              continue;
            }
          } catch (error) {
            this.logger.warn(
              {
                paymentId: payment.id,
                err: error instanceof Error ? error.message : String(error),
              },
              'Wave getSession failed during expire sweep; proceeding with release',
            );
          }
        }

        const released = await this.releasePayment(
          payment.id,
          PaymentSessionStatus.EXPIRED,
          undefined,
        );
        if (released && payment.sessionId !== null) {
          try {
            await this.wave.expireSession(payment.sessionId);
          } catch (error) {
            this.logger.warn(
              {
                paymentId: payment.id,
                sessionId: payment.sessionId,
                err: error instanceof Error ? error.message : String(error),
              },
              'Wave expireSession failed after DB release',
            );
          }
        }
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

  private async markPaidFromWebhook(
    payload: WaveWebhookPayload,
  ): Promise<void> {
    const sessionId = payload.data.id;
    const clientReference =
      typeof payload.data.client_reference === 'string'
        ? payload.data.client_reference
        : undefined;

    const payment = await this.prisma.payment.findFirst({
      where:
        clientReference !== undefined
          ? {
              OR: [{ sessionId }, { clientReference }],
            }
          : { sessionId },
      include: {
        order: { include: { items: true, customer: true, business: true } },
      },
    });

    if (payment === null) {
      this.logger.warn({ sessionId }, 'Payment not found for Wave webhook');
      throw new ServiceUnavailableException(
        'Payment record not found; retry later.',
      );
    }

    if (payment.status === PaymentSessionStatus.PAID) {
      if (payment.webhookEventId === null) {
        await this.prisma.payment.update({
          where: { id: payment.id },
          data: { webhookEventId: payload.id },
        });
      }
      return;
    }

    this.assertWebhookPaymentPayload(payload, payment);

    if (payment.status !== PaymentSessionStatus.PENDING) {
      if (TERMINAL_PAYMENT_STATUSES.includes(payment.status)) {
        if (payment.sessionId !== null) {
          const session = await this.wave.getSession(payment.sessionId);
          if (!this.isWaveSessionPaid(session)) {
            this.logger.warn(
              { paymentId: payment.id, status: payment.status },
              'Late webhook for terminal payment but Wave session not succeeded',
            );
            return;
          }
        }
        try {
          await this.inventory.assertAvailableForOrderItems(
            payment.businessId,
            payment.order.items,
          );
        } catch (error) {
          if (error instanceof ConflictError) {
            this.logger.error(
              {
                paymentId: payment.id,
                orderId: payment.orderId,
                err: error.message,
              },
              'Late payment cannot be reconciled: insufficient available stock',
            );
            throw new ServiceUnavailableException(
              'Inventory unavailable for late payment reconciliation.',
            );
          }
          throw error;
        }
        const claimed = await this.applyPaid(payment, payload.id, 'available');
        if (claimed) {
          await this.notifyCustomer({
            business: payment.order.business,
            customerPhone: payment.order.customer.phone,
            body: `Payment received ✅ Order ${payment.orderId} is confirmed. Thanks for shopping with us!`,
          });
        }
      }
      return;
    }

    try {
      await this.inventory.assertReservedForOrderItems(
        payment.businessId,
        payment.order.items,
      );
    } catch (error) {
      if (error instanceof ConflictError) {
        this.logger.error(
          {
            paymentId: payment.id,
            orderId: payment.orderId,
            err: error.message,
          },
          'Cannot accept payment: inventory no longer reserved',
        );
        throw new ServiceUnavailableException(
          'Inventory unavailable; payment cannot be confirmed.',
        );
      }
      throw error;
    }

    const claimed = await this.applyPaid(payment, payload.id, 'reserved');
    if (claimed) {
      await this.notifyCustomer({
        business: payment.order.business,
        customerPhone: payment.order.customer.phone,
        body: `Payment received ✅ Order ${payment.orderId} is confirmed. Thanks for shopping with us!`,
      });
    }
  }

  private async markFailedFromWebhook(
    payload: WaveWebhookPayload,
  ): Promise<void> {
    const sessionId = payload.data.id;
    const payment = await this.prisma.payment.findFirst({
      where: { sessionId },
    });
    if (payment === null || payment.status !== PaymentSessionStatus.PENDING) {
      return;
    }

    this.logger.warn(
      { paymentId: payment.id, eventId: payload.id },
      'Wave payment_failed; stock stays reserved until expiry',
    );

    try {
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: { webhookEventId: payload.id },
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

    const order = await this.prisma.order.findUnique({
      where: { id: payment.orderId },
      include: { customer: true, business: true },
    });
    if (order !== null) {
      await this.notifyCustomer({
        business: order.business,
        customerPhone: order.customer.phone,
        body: `Payment did not go through 😅 Your order is still waiting. Open your payment link again or wait for it to expire and checkout once more.`,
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
          ? [PaymentSessionStatus.PENDING]
          : TERMINAL_PAYMENT_STATUSES;

      const result = await tx.payment.updateMany({
        where: {
          id: payment.id,
          status: { in: fromStatuses },
        },
        data: {
          status: PaymentSessionStatus.PAID,
          ...(webhookEventId !== undefined ? { webhookEventId } : {}),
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
      },
    });
    if (payment === null || payment.status !== PaymentSessionStatus.PENDING) {
      return false;
    }

    let claimed = false;
    await this.prisma.$transaction(async (tx) => {
      const result = await tx.payment.updateMany({
        where: {
          id: payment.id,
          status: PaymentSessionStatus.PENDING,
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
        where: { id: payment.orderId },
        data: {
          status: OrderStatus.CANCELLED,
          paymentStatus: PaymentStatus.CANCELLED,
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
        await this.inventory.releaseInTx(
          tx,
          product.inventory.id,
          item.quantity,
        );
      }
    });

    if (claimed) {
      await this.notifyCustomer({
        business: payment.order.business,
        customerPhone: payment.order.customer.phone,
        body: `Payment window closed for order ${payment.orderId}. Reserved items were released. You can checkout again anytime 🛒`,
      });
    }

    return claimed;
  }

  private assertWebhookPaymentPayload(
    payload: WaveWebhookPayload,
    payment: { amountCents: number; currency: string },
  ): void {
    const amount = payload.data.amount;
    const currency = payload.data.currency;
    if (
      amount === undefined ||
      amount.length === 0 ||
      currency === undefined ||
      currency.length === 0
    ) {
      throw new ServiceUnavailableException(
        'Webhook missing amount or currency.',
      );
    }
    if (payload.data.checkout_status !== 'complete') {
      throw new ServiceUnavailableException(
        'Webhook checkout_status is not complete.',
      );
    }
    if (payload.data.payment_status !== 'succeeded') {
      throw new ServiceUnavailableException(
        'Webhook payment_status is not succeeded.',
      );
    }
    const cents = parseWaveAmountToCents(amount, currency);
    if (cents !== payment.amountCents || currency !== payment.currency) {
      this.logger.error(
        {
          expectedCents: payment.amountCents,
          gotCents: cents,
          expectedCurrency: payment.currency,
          gotCurrency: currency,
        },
        'Wave amount/currency mismatch; refusing to mark paid',
      );
      throw new ServiceUnavailableException('Wave amount/currency mismatch.');
    }
  }

  private assertSessionAmount(
    session: WaveCheckoutSession,
    payment: { amountCents: number; currency: string },
  ): void {
    const cents = parseWaveAmountToCents(session.amount, session.currency);
    if (
      cents !== payment.amountCents ||
      session.currency !== payment.currency
    ) {
      throw new ServiceUnavailableException(
        'Wave session amount/currency mismatch.',
      );
    }
  }

  private isWaveSessionPaid(session: WaveCheckoutSession): boolean {
    return (
      session.checkout_status === 'complete' &&
      session.payment_status === 'succeeded'
    );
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
    const total = (input.totalCents / 100).toFixed(2);
    await this.notifyCustomer({
      business: input.business,
      customerPhone: input.customerPhone,
      body: [
        `Your order is ready for payment 💳`,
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
    if (
      this.config.WHATSAPP_ACCESS_TOKEN === undefined ||
      this.config.WHATSAPP_ACCESS_TOKEN.length === 0
    ) {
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
      payment.status === PaymentSessionStatus.PENDING &&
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
}
