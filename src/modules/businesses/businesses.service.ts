import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BusinessRole, PlatformRole } from '../../generated/prisma/client';
import { newId } from '../../common/ids';
import { PrismaService } from '../../common/prisma';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import type { CreateBusinessDto } from './dto/create-business.dto';
import type { UpdateBusinessDto } from './dto/update-business.dto';

@Injectable()
export class BusinessesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly subscriptions: SubscriptionsService,
  ) {}

  async create(userId: string, dto: CreateBusinessDto) {
    const existing = await this.prisma.business.findUnique({
      where: { slug: dto.slug },
    });
    if (existing !== null) {
      throw new ConflictException('Business slug is already taken.');
    }

    const business = await this.prisma.$transaction(async (tx) => {
      const created = await tx.business.create({
        data: {
          id: newId(),
          name: dto.name,
          slug: dto.slug,
        },
      });

      await tx.businessMember.create({
        data: {
          id: newId(),
          businessId: created.id,
          userId,
          role: BusinessRole.OWNER,
        },
      });

      return created;
    });

    await this.subscriptions.createPendingForBusiness(business.id);

    const subscription = await this.subscriptions.getStatus(business.id);
    return { ...business, subscription };
  }

  async listMine(userId: string) {
    const businesses = await this.prisma.business.findMany({
      where: { members: { some: { userId } } },
      include: { subscription: true },
      orderBy: { createdAt: 'desc' },
    });

    return businesses.map((business) => this.withSubscriptionSummary(business));
  }

  listAll() {
    return this.prisma.business.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        subscription: true,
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
        include: { subscription: true },
      });
      if (business === null) {
        throw new NotFoundException('Business not found.');
      }
      return this.withSubscriptionSummary(business);
    }

    const business = await this.prisma.business.findFirst({
      where: { id: businessId, members: { some: { userId } } },
      include: { subscription: true },
    });
    if (business === null) {
      throw new NotFoundException('Business not found.');
    }
    return this.withSubscriptionSummary(business);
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

  private withSubscriptionSummary(business: {
    id: string;
    name: string;
    slug: string;
    whatsappPhoneNumberId: string | null;
    createdAt: Date;
    updatedAt: Date;
    subscription: {
      status: string;
      amountCents: number;
      currency: string;
      currentPeriodStart: Date | null;
      currentPeriodEnd: Date | null;
    } | null;
  }) {
    const sub = business.subscription;
    const active =
      sub !== null &&
      sub.status === 'ACTIVE' &&
      sub.currentPeriodEnd !== null &&
      sub.currentPeriodEnd > new Date();

    return {
      id: business.id,
      name: business.name,
      slug: business.slug,
      whatsappPhoneNumberId: business.whatsappPhoneNumberId,
      createdAt: business.createdAt,
      updatedAt: business.updatedAt,
      subscription:
        sub === null
          ? null
          : {
              status: sub.status,
              amountCents: sub.amountCents,
              currency: sub.currency,
              currentPeriodStart: sub.currentPeriodStart,
              currentPeriodEnd: sub.currentPeriodEnd,
              active,
              checkoutRequired: !active,
            },
    };
  }
}
