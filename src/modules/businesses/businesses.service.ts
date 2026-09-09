import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BusinessRole, PlatformRole } from '../../generated/prisma/client';
import { newId } from '../../common/ids';
import { PrismaService } from '../../common/prisma';
import type { CreateBusinessDto } from './dto/create-business.dto';
import type { UpdateBusinessDto } from './dto/update-business.dto';

@Injectable()
export class BusinessesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: CreateBusinessDto) {
    const existing = await this.prisma.business.findUnique({
      where: { slug: dto.slug },
    });
    if (existing !== null) {
      throw new ConflictException('Business slug is already taken.');
    }

    return this.prisma.$transaction(async (tx) => {
      const business = await tx.business.create({
        data: {
          id: newId(),
          name: dto.name,
          slug: dto.slug,
        },
      });

      await tx.businessMember.create({
        data: {
          id: newId(),
          businessId: business.id,
          userId,
          role: BusinessRole.OWNER,
        },
      });

      return business;
    });
  }

  listMine(userId: string) {
    return this.prisma.business.findMany({
      where: { members: { some: { userId } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  listAll() {
    return this.prisma.business.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { members: true, products: true, orders: true } },
      },
    });
  }

  async getById(
    userId: string,
    businessId: string,
    platformRole: PlatformRole = PlatformRole.USER,
  ) {
    if (platformRole === PlatformRole.SUPER_ADMIN) {
      const business = await this.prisma.business.findUnique({
        where: { id: businessId },
      });
      if (business === null) {
        throw new NotFoundException('Business not found.');
      }
      return business;
    }

    const business = await this.prisma.business.findFirst({
      where: { id: businessId, members: { some: { userId } } },
    });
    if (business === null) {
      throw new NotFoundException('Business not found.');
    }
    return business;
  }

  async update(businessId: string, dto: UpdateBusinessDto) {
    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
    });
    if (business === null) {
      throw new NotFoundException('Business not found.');
    }

    return this.prisma.business.update({
      where: { id: businessId },
      data: dto.name !== undefined ? { name: dto.name } : {},
    });
  }
}
