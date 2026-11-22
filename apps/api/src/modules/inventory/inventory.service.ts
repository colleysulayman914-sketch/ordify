import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InventoryTxnType, type Prisma } from '../../generated/prisma/client';
import { ConflictError } from '../../common/errors';
import { newId } from '../../common/ids';
import { PrismaService } from '../../common/prisma';
import type { AdjustStockDto } from './dto/adjust-stock.dto';

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  async getByProduct(businessId: string, productId: string) {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, businessId },
      include: {
        inventory: {
          include: {
            transactions: { take: 20, orderBy: { createdAt: 'desc' } },
          },
        },
      },
    });
    if (product === null || product.inventory === null) {
      throw new NotFoundException('Inventory not found.');
    }
    return product.inventory;
  }

  async adjust(businessId: string, productId: string, dto: AdjustStockDto) {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, businessId },
      include: { inventory: true },
    });
    if (product === null || product.inventory === null) {
      throw new NotFoundException('Inventory not found.');
    }

    const inventoryId = product.inventory.id;

    return this.prisma.$transaction(async (tx) => {
      if (dto.delta < 0) {
        const result = await tx.inventory.updateMany({
          where: {
            id: inventoryId,
            available: { gte: Math.abs(dto.delta) },
          },
          data: { available: { increment: dto.delta } },
        });
        if (result.count === 0) {
          throw new ConflictError('Available stock cannot be negative.', {
            productId,
            delta: dto.delta,
          });
        }
      } else if (dto.delta > 0) {
        await tx.inventory.update({
          where: { id: inventoryId },
          data: { available: { increment: dto.delta } },
        });
      }

      const updated = await tx.inventory.findUniqueOrThrow({
        where: { id: inventoryId },
      });

      await tx.inventoryTransaction.create({
        data: {
          id: newId(),
          inventoryId,
          type: InventoryTxnType.ADJUSTMENT,
          delta: dto.delta,
          availableAfter: updated.available,
          reservedAfter: updated.reserved,
          soldAfter: updated.sold,
          note: dto.note,
        },
      });

      return updated;
    });
  }

  /**
   * Verify each line has enough available stock before checkout reserves it.
   */
  async assertAvailableForOrderItems(
    businessId: string,
    items: Array<{ productId: string; quantity: number }>,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const db = tx ?? this.prisma;
    for (const item of items) {
      const product = await db.product.findFirst({
        where: { id: item.productId, businessId },
        include: { inventory: true },
      });
      if (product === null) {
        throw new NotFoundException(`Product ${item.productId} not found.`);
      }
      if (!product.active) {
        throw new BadRequestException(`Product ${product.name} is not active.`);
      }
      if (product.inventory === null) {
        throw new NotFoundException(`Inventory missing for ${product.name}.`);
      }
      if (product.inventory.available < item.quantity) {
        throw new ConflictError(
          `Insufficient available stock for ${product.name}.`,
          {
            productId: item.productId,
            available: product.inventory.available,
            quantity: item.quantity,
          },
        );
      }
    }
  }

  /**
   * Verify reserved stock is intact before creating a payment session or
   * accepting payment — never collect money without fulfillable inventory.
   */
  async assertReservedForOrderItems(
    businessId: string,
    items: Array<{ productId: string; quantity: number }>,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const db = tx ?? this.prisma;
    for (const item of items) {
      const product = await db.product.findFirst({
        where: { id: item.productId, businessId },
        include: { inventory: true },
      });
      if (product === null) {
        throw new NotFoundException(`Product ${item.productId} not found.`);
      }
      if (!product.active) {
        throw new BadRequestException(`Product ${product.name} is not active.`);
      }
      if (product.inventory === null) {
        throw new NotFoundException(`Inventory missing for ${product.name}.`);
      }
      if (product.inventory.reserved < item.quantity) {
        throw new ConflictError(
          `Insufficient reserved stock to collect payment for ${product.name}.`,
          {
            productId: item.productId,
            reserved: product.inventory.reserved,
            quantity: item.quantity,
          },
        );
      }
    }
  }

  /** Atomically move qty from available → reserved (used by checkout). */
  async reserveInTx(
    tx: Prisma.TransactionClient,
    inventoryId: string,
    qty: number,
  ) {
    const result = await tx.inventory.updateMany({
      where: { id: inventoryId, available: { gte: qty } },
      data: {
        available: { decrement: qty },
        reserved: { increment: qty },
      },
    });

    if (result.count === 0) {
      throw new ConflictError('Insufficient available stock to reserve.', {
        inventoryId,
        qty,
      });
    }

    const updated = await tx.inventory.findUniqueOrThrow({
      where: { id: inventoryId },
    });

    await tx.inventoryTransaction.create({
      data: {
        id: newId(),
        inventoryId,
        type: InventoryTxnType.RESERVE,
        delta: -qty,
        availableAfter: updated.available,
        reservedAfter: updated.reserved,
        soldAfter: updated.sold,
        note: 'Checkout reservation',
      },
    });

    return updated;
  }

  /** Atomically move qty from reserved → sold (used on verified payment). */
  async saleInTx(
    tx: Prisma.TransactionClient,
    inventoryId: string,
    qty: number,
  ) {
    const result = await tx.inventory.updateMany({
      where: { id: inventoryId, reserved: { gte: qty } },
      data: {
        reserved: { decrement: qty },
        sold: { increment: qty },
      },
    });

    if (result.count === 0) {
      throw new ConflictError('Insufficient reserved stock to sell.', {
        inventoryId,
        qty,
      });
    }

    const updated = await tx.inventory.findUniqueOrThrow({
      where: { id: inventoryId },
    });

    await tx.inventoryTransaction.create({
      data: {
        id: newId(),
        inventoryId,
        type: InventoryTxnType.SALE,
        delta: -qty,
        availableAfter: updated.available,
        reservedAfter: updated.reserved,
        soldAfter: updated.sold,
        note: 'Payment confirmed sale',
      },
    });

    return updated;
  }

  /** Atomically move qty from available → sold (late payment after expiry). */
  async soldFromAvailableInTx(
    tx: Prisma.TransactionClient,
    inventoryId: string,
    qty: number,
  ) {
    const result = await tx.inventory.updateMany({
      where: { id: inventoryId, available: { gte: qty } },
      data: {
        available: { decrement: qty },
        sold: { increment: qty },
      },
    });

    if (result.count === 0) {
      throw new ConflictError('Insufficient available stock to sell.', {
        inventoryId,
        qty,
      });
    }

    const updated = await tx.inventory.findUniqueOrThrow({
      where: { id: inventoryId },
    });

    await tx.inventoryTransaction.create({
      data: {
        id: newId(),
        inventoryId,
        type: InventoryTxnType.SALE,
        delta: -qty,
        availableAfter: updated.available,
        reservedAfter: updated.reserved,
        soldAfter: updated.sold,
        note: 'Late payment confirmed sale from available',
      },
    });

    return updated;
  }

  /** Atomically move qty from reserved → available (payment failed/expired). */
  async releaseInTx(
    tx: Prisma.TransactionClient,
    inventoryId: string,
    qty: number,
  ) {
    const result = await tx.inventory.updateMany({
      where: { id: inventoryId, reserved: { gte: qty } },
      data: {
        reserved: { decrement: qty },
        available: { increment: qty },
      },
    });

    if (result.count === 0) {
      throw new ConflictError('Insufficient reserved stock to release.', {
        inventoryId,
        qty,
      });
    }

    const updated = await tx.inventory.findUniqueOrThrow({
      where: { id: inventoryId },
    });

    await tx.inventoryTransaction.create({
      data: {
        id: newId(),
        inventoryId,
        type: InventoryTxnType.RELEASE,
        delta: qty,
        availableAfter: updated.available,
        reservedAfter: updated.reserved,
        soldAfter: updated.sold,
        note: 'Payment failed or expired release',
      },
    });

    return updated;
  }
}
