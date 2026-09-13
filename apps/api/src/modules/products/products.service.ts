import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { newId } from '../../common/ids';
import { PrismaService } from '../../common/prisma';
import type { CreateProductDto } from './dto/create-product.dto';
import type { UpdateProductDto } from './dto/update-product.dto';

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(businessId: string, dto: CreateProductDto) {
    if (dto.sku !== undefined) {
      const existingSku = await this.prisma.product.findUnique({
        where: {
          businessId_sku: { businessId, sku: dto.sku },
        },
      });
      if (existingSku !== null) {
        throw new ConflictException('SKU already exists for this business.');
      }
    }

    if (dto.categoryId !== undefined) {
      const category = await this.prisma.category.findFirst({
        where: { id: dto.categoryId, businessId },
      });
      if (category === null) {
        throw new NotFoundException('Category not found.');
      }
    }

    const initialAvailable = dto.initialAvailable ?? 0;

    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          id: newId(),
          businessId,
          name: dto.name,
          description: dto.description,
          sku: dto.sku,
          priceCents: dto.priceCents,
          currency: dto.currency ?? 'GMD',
          imageUrl: dto.imageUrl,
          categoryId: dto.categoryId,
          active: dto.active ?? true,
          minStock: dto.minStock ?? 0,
        },
      });

      await tx.inventory.create({
        data: {
          id: newId(),
          productId: product.id,
          available: initialAvailable,
          reserved: 0,
          sold: 0,
        },
      });

      return product;
    });
  }

  list(businessId: string, query?: string) {
    return this.search({ businessId, query });
  }

  search(input: { businessId: string; query?: string }) {
    const q = input.query?.trim();
    return this.prisma.product.findMany({
      where: {
        businessId: input.businessId,
        active: true,
        ...(q !== undefined && q.length > 0
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' } },
                { sku: { contains: q, mode: 'insensitive' } },
                { description: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: { inventory: true },
      orderBy: { name: 'asc' },
    });
  }

  async get(businessId: string, productId: string) {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, businessId },
      include: { inventory: true },
    });
    if (product === null) {
      throw new NotFoundException('Product not found.');
    }
    return product;
  }

  async update(businessId: string, productId: string, dto: UpdateProductDto) {
    await this.get(businessId, productId);

    if (dto.sku !== undefined && dto.sku !== null) {
      const existingSku = await this.prisma.product.findUnique({
        where: {
          businessId_sku: { businessId, sku: dto.sku },
        },
      });
      if (existingSku !== null && existingSku.id !== productId) {
        throw new ConflictException('SKU already exists for this business.');
      }
    }

    if (dto.categoryId !== undefined && dto.categoryId !== null) {
      const category = await this.prisma.category.findFirst({
        where: { id: dto.categoryId, businessId },
      });
      if (category === null) {
        throw new NotFoundException('Category not found.');
      }
    }

    return this.prisma.product.update({
      where: { id: productId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description }
          : {}),
        ...(dto.sku !== undefined ? { sku: dto.sku } : {}),
        ...(dto.priceCents !== undefined ? { priceCents: dto.priceCents } : {}),
        ...(dto.currency !== undefined ? { currency: dto.currency } : {}),
        ...(dto.imageUrl !== undefined ? { imageUrl: dto.imageUrl } : {}),
        ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
        ...(dto.active !== undefined ? { active: dto.active } : {}),
        ...(dto.minStock !== undefined ? { minStock: dto.minStock } : {}),
      },
      include: { inventory: true },
    });
  }

  async remove(businessId: string, productId: string) {
    await this.get(businessId, productId);
    await this.prisma.product.delete({ where: { id: productId } });
    return { deleted: true };
  }
}
