import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  OrderStatus,
  PaymentStatus,
  Prisma,
} from '../../generated/prisma/client';
import { newId } from '../../common/ids';
import { PrismaService } from '../../common/prisma';
import { InventoryService } from '../inventory/inventory.service';
import { PaymentsService } from '../payments/payments.service';
import { effectiveUnitPrice } from '../products/price-negotiation';
import type { PaymentLinkSummary } from '../payments/modem.types';
import type { CheckoutDto } from './dto/checkout.dto';

type OrderItemRow = {
  id: string;
  orderId: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
};

type CheckoutOrder = {
  id: string;
  businessId: string;
  customerId: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  subtotalCents: number;
  deliveryCents: number;
  totalCents: number;
  currency: string;
  deliveryAddress: string | null;
  idempotencyKey: string;
  createdAt: Date;
  updatedAt: Date;
  items: OrderItemRow[];
};

export type CheckoutResult = CheckoutOrder & {
  payment: PaymentLinkSummary | null;
};

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryService,
    private readonly payments: PaymentsService,
  ) {}

  /**
   * Customer-scoped order read for AI tools / WhatsApp.
   * When `orderId` is omitted, returns the customer's most recent order.
   */
  async getForCustomer(
    businessId: string,
    customerId: string,
    orderId?: string,
  ) {
    if (orderId !== undefined && orderId.length > 0) {
      const order = await this.prisma.order.findFirst({
        where: { id: orderId, businessId, customerId },
        include: { items: true, payment: true },
      });
      if (order === null) {
        throw new NotFoundException('Order not found.');
      }
      return order;
    }

    const latest = await this.prisma.order.findFirst({
      where: { businessId, customerId },
      include: { items: true, payment: true },
      orderBy: { createdAt: 'desc' },
    });
    if (latest === null) {
      throw new NotFoundException('No orders found for this customer.');
    }
    return latest;
  }

  async checkout(
    businessId: string,
    dto: CheckoutDto,
  ): Promise<CheckoutResult> {
    const existing = await this.prisma.order.findUnique({
      where: {
        businessId_idempotencyKey: {
          businessId,
          idempotencyKey: dto.idempotencyKey,
        },
      },
      include: { items: true, payment: true },
    });
    if (existing !== null) {
      if (existing.customerId !== dto.customerId) {
        throw new ConflictException(
          'Idempotency key already used for a different customer.',
        );
      }
      return this.asCheckoutResult(existing, businessId);
    }

    const customer = await this.prisma.customer.findUnique({
      where: { id: dto.customerId },
    });
    if (customer === null) {
      throw new NotFoundException('Customer not found.');
    }

    // Bargained deals, read before the serializable transaction so concurrent
    // checkouts don't conflict on this table. Only this customer's own rows.
    const negotiations = await this.prisma.priceNegotiation.findMany({
      where: { businessId, customerId: dto.customerId },
    });
    const dealByProduct = new Map(negotiations.map((n) => [n.productId, n]));

    let order: CheckoutOrder;
    try {
      order = await withSerializationRetry(() =>
        this.prisma.$transaction(
          async (tx) => {
            const locked = await tx.$queryRaw<{ id: string }[]>`
            SELECT id FROM carts
            WHERE business_id = ${businessId}::uuid
              AND customer_id = ${dto.customerId}::uuid
            FOR UPDATE
          `;

            if (locked.length === 0) {
              throw new BadRequestException('Cart is empty.');
            }

            const cart = await tx.cart.findUnique({
              where: { id: locked[0].id },
              include: {
                items: {
                  include: {
                    product: { include: { inventory: true } },
                  },
                },
              },
            });

            if (cart === null || cart.items.length === 0) {
              throw new BadRequestException('Cart is empty.');
            }

            const currencies = new Set(
              cart.items.map((item) => item.product.currency),
            );
            if (currencies.size > 1) {
              throw new BadRequestException('Cart contains mixed currencies.');
            }

            await this.inventory.assertAvailableForOrderItems(
              businessId,
              cart.items.map((item) => ({
                productId: item.productId,
                quantity: item.quantity,
              })),
              tx,
            );

            // Bargained deals replace the first price for this customer.
            const unitPrice = (item: (typeof cart.items)[number]) =>
              effectiveUnitPrice(
                item.product,
                dealByProduct.get(item.productId) ?? null,
              );

            const subtotalCents = cart.items.reduce(
              (sum, item) => sum + unitPrice(item) * item.quantity,
              0,
            );
            const deliveryCents = 0;
            const totalCents = subtotalCents + deliveryCents;
            const currency = cart.items[0]?.product.currency ?? 'GMD';
            const cartItemIds = cart.items.map((item) => item.id);

            const created = await tx.order.create({
              data: {
                id: newId(),
                businessId,
                customerId: dto.customerId,
                status: OrderStatus.AWAITING_PAYMENT,
                paymentStatus: PaymentStatus.UNPAID,
                subtotalCents,
                deliveryCents,
                totalCents,
                currency,
                deliveryAddress: dto.deliveryAddress,
                idempotencyKey: dto.idempotencyKey,
                items: {
                  create: cart.items.map((item) => ({
                    id: newId(),
                    productId: item.productId,
                    productName: item.product.name,
                    quantity: item.quantity,
                    unitPriceCents: unitPrice(item),
                    lineTotalCents: unitPrice(item) * item.quantity,
                  })),
                },
              },
              include: { items: true },
            });

            for (const item of cart.items) {
              await this.inventory.reserveInTx(
                tx,
                item.product.inventory!.id,
                item.quantity,
              );
            }

            await tx.cartItem.deleteMany({
              where: { id: { in: cartItemIds } },
            });

            // A deal is used up by the order it went into; deals on other
            // products stay for later.
            const usedDealIds = cart.items
              .map((item) => dealByProduct.get(item.productId)?.id)
              .filter((id): id is string => id !== undefined);
            if (usedDealIds.length > 0) {
              await tx.priceNegotiation.deleteMany({
                where: { id: { in: usedDealIds } },
              });
            }

            return created;
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        ),
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const again = await this.prisma.order.findUnique({
          where: {
            businessId_idempotencyKey: {
              businessId,
              idempotencyKey: dto.idempotencyKey,
            },
          },
          include: { items: true, payment: true },
        });
        if (again !== null) {
          if (again.customerId !== dto.customerId) {
            throw new ConflictException(
              'Idempotency key already used for a different customer.',
            );
          }
          return this.asCheckoutResult(again, businessId);
        }
      }
      throw error;
    }

    let payment: PaymentLinkSummary | null = null;
    try {
      payment = await this.payments.ensurePaymentForOrder({
        id: order.id,
        businessId: order.businessId,
        customerId: order.customerId,
        totalCents: order.totalCents,
        currency: order.currency,
        status: order.status,
        paymentStatus: order.paymentStatus,
        items: order.items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
        })),
      });
    } catch (error) {
      this.logger.warn(
        {
          orderId: order.id,
          err: error instanceof Error ? error.message : String(error),
        },
        'Payment session not created after checkout',
      );
    }

    const refreshed = await this.prisma.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { items: true },
    });

    return {
      ...refreshed,
      payment,
    };
  }

  private async asCheckoutResult(
    order: {
      id: string;
      businessId: string;
      customerId: string;
      status: OrderStatus;
      paymentStatus: PaymentStatus;
      subtotalCents: number;
      deliveryCents: number;
      totalCents: number;
      currency: string;
      deliveryAddress: string | null;
      idempotencyKey: string;
      createdAt: Date;
      updatedAt: Date;
      items: OrderItemRow[];
      payment?: {
        id: string;
        sessionId: string | null;
        launchUrl: string | null;
        status: string;
        expiresAt: Date;
        amountCents: number;
        currency: string;
      } | null;
    },
    businessId: string,
  ): Promise<CheckoutResult> {
    let summary: PaymentLinkSummary | null =
      order.payment === undefined || order.payment === null
        ? null
        : {
            id: order.payment.id,
            sessionId: order.payment.sessionId,
            launchUrl: order.payment.launchUrl,
            status: order.payment.status,
            expiresAt: order.payment.expiresAt,
            amountCents: order.payment.amountCents,
            currency: order.payment.currency,
          };

    if (order.status === OrderStatus.AWAITING_PAYMENT) {
      try {
        const ensured = await this.payments.ensurePaymentForOrder({
          id: order.id,
          businessId,
          customerId: order.customerId,
          totalCents: order.totalCents,
          currency: order.currency,
          status: order.status,
          paymentStatus: order.paymentStatus,
          items: order.items.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
          })),
        });
        if (ensured !== null) {
          summary = ensured;
        }
      } catch (error) {
        this.logger.warn(
          {
            orderId: order.id,
            err: error instanceof Error ? error.message : String(error),
          },
          'Payment session not ensured on checkout replay',
        );
      }
    }

    return {
      id: order.id,
      businessId: order.businessId,
      customerId: order.customerId,
      status: order.status,
      paymentStatus: order.paymentStatus,
      subtotalCents: order.subtotalCents,
      deliveryCents: order.deliveryCents,
      totalCents: order.totalCents,
      currency: order.currency,
      deliveryAddress: order.deliveryAddress,
      idempotencyKey: order.idempotencyKey,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
      items: order.items,
      payment: summary,
    };
  }
}

const SERIALIZATION_ATTEMPTS = 5;

/**
 * Serializable transactions can be cancelled by Postgres when they overlap
 * (P2034 / SQLSTATE 40001). Retrying is the documented way to handle it; the
 * idempotency key still prevents duplicate orders.
 */
async function withSerializationRetry<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      const conflict =
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034';
      if (!conflict || attempt >= SERIALIZATION_ATTEMPTS) throw error;
      // Random spacing so colliding checkouts don't retry in lockstep.
      const delayMs = 25 * attempt + Math.random() * 75 * attempt;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}
