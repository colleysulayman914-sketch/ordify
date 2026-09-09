import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { ConflictError } from '../../common/errors';
import { newId } from '../../common/ids';
import { PrismaService } from '../../common/prisma';
import type { AddCartItemDto } from './dto/add-cart-item.dto';
import type { UpdateCartItemDto } from './dto/update-cart-item.dto';

@Injectable()
export class CartService {
  constructor(private readonly prisma: PrismaService) {}

  async getOrCreate(businessId: string, customerId: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
    });
    if (customer === null) {
      throw new NotFoundException('Customer not found.');
    }

    const existing = await this.prisma.cart.findUnique({
      where: {
        businessId_customerId: { businessId, customerId },
      },
      include: { items: { include: { product: true } } },
    });
    if (existing !== null) {
      return existing;
    }

    try {
      return await this.prisma.cart.create({
        data: {
          id: newId(),
          businessId,
          customerId,
        },
        include: { items: { include: { product: true } } },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const retry = await this.prisma.cart.findUnique({
          where: {
            businessId_customerId: { businessId, customerId },
          },
          include: { items: { include: { product: true } } },
        });
        if (retry !== null) {
          return retry;
        }
      }
      throw error;
    }
  }

  get(businessId: string, customerId: string) {
    return this.getOrCreate(businessId, customerId);
  }

  async addItem(businessId: string, dto: AddCartItemDto) {
    await this.assertStock(businessId, dto.productId, dto.quantity);
    const cart = await this.getOrCreate(businessId, dto.customerId);

    const existing = await this.prisma.cartItem.findUnique({
      where: {
        cartId_productId: { cartId: cart.id, productId: dto.productId },
      },
    });

    if (existing !== null) {
      const nextQty = existing.quantity + dto.quantity;
      await this.assertStock(businessId, dto.productId, nextQty);
      await this.prisma.cartItem.update({
        where: { id: existing.id },
        data: { quantity: { increment: dto.quantity } },
      });
    } else {
      try {
        await this.prisma.cartItem.create({
          data: {
            id: newId(),
            cartId: cart.id,
            productId: dto.productId,
            quantity: dto.quantity,
          },
        });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ) {
          const line = await this.prisma.cartItem.findUnique({
            where: {
              cartId_productId: { cartId: cart.id, productId: dto.productId },
            },
          });
          if (line !== null) {
            const nextQty = line.quantity + dto.quantity;
            await this.assertStock(businessId, dto.productId, nextQty);
            await this.prisma.cartItem.update({
              where: { id: line.id },
              data: { quantity: { increment: dto.quantity } },
            });
          } else {
            throw error;
          }
        } else {
          throw error;
        }
      }
    }

    return this.getOrCreate(businessId, dto.customerId);
  }

  async updateItem(
    businessId: string,
    productId: string,
    dto: UpdateCartItemDto,
  ) {
    await this.assertStock(businessId, productId, dto.quantity);
    const cart = await this.getOrCreate(businessId, dto.customerId);
    const item = await this.prisma.cartItem.findUnique({
      where: {
        cartId_productId: { cartId: cart.id, productId },
      },
    });
    if (item === null) {
      throw new NotFoundException('Cart item not found.');
    }

    await this.prisma.cartItem.update({
      where: { id: item.id },
      data: { quantity: dto.quantity },
    });

    return this.getOrCreate(businessId, dto.customerId);
  }

  async removeItem(businessId: string, customerId: string, productId: string) {
    const cart = await this.getOrCreate(businessId, customerId);
    await this.prisma.cartItem.deleteMany({
      where: { cartId: cart.id, productId },
    });
    return this.getOrCreate(businessId, customerId);
  }

  async clear(businessId: string, customerId: string) {
    const cart = await this.getOrCreate(businessId, customerId);
    await this.prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
    return this.getOrCreate(businessId, customerId);
  }

  private async assertStock(
    businessId: string,
    productId: string,
    quantity: number,
  ) {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, businessId },
      include: { inventory: true },
    });
    if (product === null) {
      throw new NotFoundException('Product not found.');
    }
    if (!product.active) {
      throw new BadRequestException('Product is not active.');
    }
    if (product.inventory === null) {
      throw new NotFoundException('Inventory not found.');
    }
    if (product.inventory.available < quantity) {
      throw new ConflictError('Insufficient available stock.', {
        productId,
        available: product.inventory.available,
        quantity,
      });
    }
  }
}
