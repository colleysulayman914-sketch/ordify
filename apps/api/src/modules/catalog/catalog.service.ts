import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { newId } from '../../common/ids';
import { PrismaService } from '../../common/prisma';
import type { CreateCategoryDto } from './dto/create-category.dto';
import type { UpdateCategoryDto } from './dto/update-category.dto';

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async create(businessId: string, dto: CreateCategoryDto) {
    const existing = await this.prisma.category.findUnique({
      where: {
        businessId_name: { businessId, name: dto.name },
      },
    });
    if (existing !== null) {
      throw new ConflictException('Category name already exists.');
    }

    return this.prisma.category.create({
      data: {
        id: newId(),
        businessId,
        name: dto.name,
      },
    });
  }

  list(businessId: string) {
    return this.prisma.category.findMany({
      where: { businessId },
      orderBy: { name: 'asc' },
    });
  }

  async get(businessId: string, categoryId: string) {
    const category = await this.prisma.category.findFirst({
      where: { id: categoryId, businessId },
    });
    if (category === null) {
      throw new NotFoundException('Category not found.');
    }
    return category;
  }

  async update(businessId: string, categoryId: string, dto: UpdateCategoryDto) {
    await this.get(businessId, categoryId);
    return this.prisma.category.update({
      where: { id: categoryId },
      data: dto.name !== undefined ? { name: dto.name } : {},
    });
  }

  async remove(businessId: string, categoryId: string) {
    await this.get(businessId, categoryId);
    await this.prisma.category.delete({ where: { id: categoryId } });
    return { deleted: true };
  }
}
