import {
  BadRequestException,
  ConflictException,
  Injectable,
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
import type { CheckoutDto } from './dto/checkout.dto';

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryService,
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
        include: { items: true },
      });
      if (order === null) {
        throw new NotFoundException('Order not found.');
      }
      return order;
    }

    const latest = await this.prisma.order.findFirst({
      where: { businessId, customerId },
      include: { items: true },
      orderBy: { createdAt: 'desc' },
    });
    if (latest === null) {
      throw new NotFoundException('No orders found for this customer.');
    }
    return latest;
  }

  async checkout(businessId: string, dto: CheckoutDto) {
    const existing = await this.prisma.order.findUnique({
      where: {
        businessId_idempotencyKey: {
          businessId,
          idempotencyKey: dto.idempotencyKey,
        },
      },
      include: { items: true },
    });
    if (existing !== null) {
      if (existing.customerId !== dto.customerId) {
        throw new ConflictException(
          'Idempotency key already used for a different customer.',
        );
      }
      return existing;
    }

    const customer = await this.prisma.customer.findUnique({
      where: { id: dto.customerId },
    });
    if (customer === null) {
      throw new NotFoundException('Customer not found.');
    }

    try {
      return await this.prisma.$transaction(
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

          for (const item of cart.items) {
            const { product } = item;
            if (!product.active) {
              throw new BadRequestException(
                `Product ${product.name} is not active.`,
              );
            }
            if (product.inventory === null) {
              throw new NotFoundException(
                `Inventory missing for ${product.name}.`,
              );
            }
          }

          const subtotalCents = cart.items.reduce(
            (sum, item) => sum + item.product.priceCents * item.quantity,
            0,
          );
          const deliveryCents = 0;
          const totalCents = subtotalCents + deliveryCents;
          const currency = cart.items[0]?.product.currency ?? 'GMD';
          const cartItemIds = cart.items.map((item) => item.id);

          const order = await tx.order.create({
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
                  unitPriceCents: item.product.priceCents,
                  lineTotalCents: item.product.priceCents * item.quantity,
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

          return order;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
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
          include: { items: true },
        });
        if (again !== null) {
          if (again.customerId !== dto.customerId) {
            throw new ConflictException(
              'Idempotency key already used for a different customer.',
            );
          }
          return again;
        }
      }
      throw error;
    }
  }
}
