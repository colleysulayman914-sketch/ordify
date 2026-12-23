import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BillingInterval,
  BookingStatus,
  type Business,
  BusinessRole,
  PlatformRole,
  Prisma,
  SubscriptionPlanTier,
  SubscriptionStatus,
} from '../../generated/prisma/client';
import { newId } from '../../common/ids';
import { PrismaService } from '../../common/prisma';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import type { CreateBusinessDto } from './dto/create-business.dto';
import type { UpdateBusinessDto } from './dto/update-business.dto';
import { type BusinessOffering, businessOffering } from './business-categories';
import { profileUpdateData, toProfile } from './business-profile';
import { NUMBER_TAKEN_MESSAGE } from './whatsapp-connection.service';
import { formatWhatsAppPhone, parseWhatsAppPhone } from './whatsapp-phone';

function assertOffersSomething(offering: BusinessOffering) {
  if (!offering.sellsProducts && !offering.offersServices) {
    throw new BadRequestException(
      'Choose what your shop offers: products, services or both.',
    );
  }
}

@Injectable()
export class BusinessesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly subscriptions: SubscriptionsService,
  ) {}

  async create(userId: string, dto: CreateBusinessDto) {
    const offering = businessOffering(dto);
    assertOffersSomething(offering);

    const existing = await this.prisma.business.findUnique({
      where: { slug: dto.slug },
    });
    if (existing !== null) {
      throw new ConflictException('Business slug is already taken.');
    }

    // Stored only; the code is sent from the WhatsApp page so typos can be fixed first.
    const phone = parseWhatsAppPhone(
      dto.whatsappCountryCode,
      dto.whatsappPhoneNumber,
    );
    const numberTaken = await this.prisma.business.findUnique({
      where: { whatsappPhoneNumber: phone.fullNumber },
    });
    if (numberTaken !== null) {
      throw new ConflictException(NUMBER_TAKEN_MESSAGE);
    }

    let business;
    try {
      business = await this.prisma.$transaction(async (tx) => {
        const created = await tx.business.create({
          data: {
            id: newId(),
            name: dto.name,
            slug: dto.slug,
            category: dto.category,
            sellsProducts: offering.sellsProducts,
            offersServices: offering.offersServices,
            whatsappCountryCode: phone.countryCode,
            whatsappPhoneNumber: phone.fullNumber,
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
    } catch (error) {
      // Lost a race with another signup using the same slug or number.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'That shop slug or WhatsApp number is already in use.',
        );
      }
      throw error;
    }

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

  async listAll() {
    const businesses = await this.prisma.business.findMany({
      orderBy: { name: 'asc' },
      include: {
        subscription: true,
        _count: { select: { members: true, products: true, orders: true } },
      },
    });

    return businesses.map((business) => ({
      ...this.withSubscriptionSummary(business),
      memberCount: business._count.members,
      productCount: business._count.products,
      orderCount: business._count.orders,
    }));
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
      return {
        ...this.withSubscriptionSummary(business),
        subscription: this.subscriptions.platformAdminSummary(),
      };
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

    const offering = {
      sellsProducts: dto.sellsProducts ?? business.sellsProducts,
      offersServices: dto.offersServices ?? business.offersServices,
    };
    // A new category on its own adds what that kind of shop usually offers.
    if (dto.category !== undefined && dto.category !== business.category) {
      const usual = businessOffering({ category: dto.category });
      if (dto.sellsProducts === undefined && usual.sellsProducts) {
        offering.sellsProducts = true;
      }
      if (dto.offersServices === undefined && usual.offersServices) {
        offering.offersServices = true;
      }
    }
    assertOffersSomething(offering);
    if (business.offersServices && !offering.offersServices) {
      await this.assertNoUpcomingBookings(businessId);
    }

    return this.prisma.business.update({
      where: { id: businessId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...offering,
        ...profileUpdateData(dto),
      },
    });
  }

  /** Turning services off hides Bookings, so none may still be coming up. */
  private async assertNoUpcomingBookings(businessId: string) {
    const upcoming = await this.prisma.booking.count({
      where: {
        businessId,
        status: { not: BookingStatus.CANCELLED },
        endsAt: { gt: new Date() },
      },
    });
    if (upcoming > 0) {
      throw new BadRequestException(
        `You still have ${upcoming} upcoming ${upcoming === 1 ? 'booking' : 'bookings'}. Finish or cancel ${upcoming === 1 ? 'it' : 'them'} before turning services off.`,
      );
    }
  }

  private withSubscriptionSummary(
    business: Business & {
      subscription: {
        status: SubscriptionStatus;
        planTier: SubscriptionPlanTier;
        billingInterval: BillingInterval | null;
        amountCents: number;
        currency: string;
        trialEndsAt: Date | null;
        currentPeriodStart: Date | null;
        currentPeriodEnd: Date | null;
      } | null;
    },
  ) {
    const sub = business.subscription;

    return {
      id: business.id,
      name: business.name,
      slug: business.slug,
      category: business.category,
      sellsProducts: business.sellsProducts,
      offersServices: business.offersServices,
      whatsappPhoneNumberId: business.whatsappPhoneNumberId,
      whatsappPhoneNumber: formatWhatsAppPhone(
        business.whatsappCountryCode,
        business.whatsappPhoneNumber,
      ),
      whatsappStatus: business.whatsappStatus,
      profile: toProfile(business),
      createdAt: business.createdAt,
      updatedAt: business.updatedAt,
      subscription: sub === null ? null : this.subscriptions.summarize(sub),
    };
  }
}
