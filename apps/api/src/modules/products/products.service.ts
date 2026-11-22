import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { newId } from '../../common/ids';
import { PrismaService } from '../../common/prisma';
import type { CreateProductDto } from './dto/create-product.dto';
import type { ListProductsQueryDto } from './dto/list-products-query.dto';
import type { UpdateProductDto } from './dto/update-product.dto';

const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 10;

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(businessId: string, dto: CreateProductDto) {
    assertLastPrice(dto.priceCents, dto.minPriceCents ?? null);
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
          minPriceCents: dto.minPriceCents ?? null,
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

  async list(businessId: string, query: ListProductsQueryDto = {}) {
    const page = query.page ?? DEFAULT_PAGE;
    const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;
    const q = query.q?.trim();
    const categoryId = query.categoryId;

    const where: Prisma.ProductWhereInput = {
      businessId,
      ...(categoryId !== undefined ? { categoryId } : {}),
      ...(q !== undefined && q.length > 0
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { sku: { contains: q, mode: 'insensitive' } },
              { description: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, activeCount, stockAgg, lowStockRows] = await Promise.all([
      this.prisma.product.count({ where }),
      this.prisma.product.count({ where: { businessId, active: true } }),
      this.prisma.inventory.aggregate({
        where: { product: { businessId } },
        _sum: { available: true, sold: true },
      }),
      // available and min_stock live on different columns, so Prisma `where` cannot compare them.
      this.prisma.$queryRaw<{ count: number }[]>`
        SELECT COUNT(*)::int AS count
        FROM products AS p
        INNER JOIN inventories AS i ON i.product_id = p.id
        WHERE p.business_id = ${businessId}::uuid
          AND i.available <= p.min_stock
      `,
    ]);

    const pageCount = total === 0 ? 0 : Math.ceil(total / pageSize);
    const safePage =
      pageCount === 0 ? 1 : Math.min(Math.max(page, 1), pageCount);

    const items = await this.prisma.product.findMany({
      where,
      include: { inventory: true },
      orderBy: { createdAt: 'desc' },
      skip: (safePage - 1) * pageSize,
      take: pageSize,
    });

    return {
      items,
      total,
      page: safePage,
      pageSize,
      pageCount,
      summary: {
        activeCount,
        stockTotal: stockAgg._sum.available ?? 0,
        soldTotal: stockAgg._sum.sold ?? 0,
        lowStockCount: Number(lowStockRows[0]?.count ?? 0),
      },
    };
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
    const current = await this.get(businessId, productId);
    if (dto.priceCents !== undefined || dto.minPriceCents !== undefined) {
      assertLastPrice(
        dto.priceCents ?? current.priceCents,
        dto.minPriceCents !== undefined
          ? dto.minPriceCents
          : current.minPriceCents,
      );
    }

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
        ...(dto.minPriceCents !== undefined
          ? { minPriceCents: dto.minPriceCents }
          : {}),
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

/** The last (bargaining) price can't be above the first price. */
function assertLastPrice(priceCents: number, minPriceCents: number | null) {
  if (minPriceCents !== null && minPriceCents > priceCents) {
    throw new BadRequestException(
      'The last price cannot be higher than the first price.',
    );
  }
}
