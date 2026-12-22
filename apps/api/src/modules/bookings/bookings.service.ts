import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  BookingCancelReason,
  BookingStatus,
  MessageDirection,
  type Prisma,
} from '../../generated/prisma/client';
import { newId } from '../../common/ids';
import { PrismaService } from '../../common/prisma';
import { PaymentsService } from '../payments/payments.service';
import { WhatsAppClient } from '../whatsapp/whatsapp.client';
import {
  BOOKING_LIMITS,
  BOOKING_LIMIT_MESSAGES,
  assertCustomerMayCancel,
} from './booking-limits';
import {
  SLOT_PROBLEM_MESSAGES,
  availableSlots,
  checkSlot,
  formatClock,
  formatDateTime,
  occupiedRange,
  parseClock,
  parseDate,
  parseDateTime,
  startOfDay,
  type DayHours,
} from './booking-slots';
import {
  findHomeArea,
  locationFromMessage,
  mapsLink,
  parseHomeAreas,
  type HomeServiceArea,
  type SharedLocation,
} from './home-service';
import type {
  CreateServiceDto,
  UpdateBookingSettingsDto,
  UpdateServiceDto,
} from './dto/bookings.dto';

/** Bookings that take a chair: confirmed, or held while awaiting payment. */
const ACTIVE_BOOKING_STATUSES: BookingStatus[] = [
  BookingStatus.CONFIRMED,
  BookingStatus.PENDING_PAYMENT,
];

const DAY_MS = 24 * 60 * 60 * 1000;
/** Longest travel time a shop can set; widens the day's booking lookup. */
export const MAX_TRAVEL_MINUTES = 180;
/** How far back a shared location still counts for a new home booking. */
const LOCATION_LOOKBACK_MS = 2 * DAY_MS;

export interface HomeVisitInput {
  area: string;
  address?: string;
  latitude?: number;
  longitude?: number;
}
const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly whatsapp: WhatsAppClient,
    private readonly payments: PaymentsService,
  ) {}

  // ─── Services ──────────────────────────────────────────────────────────

  listServices(businessId: string, includeInactive = false) {
    return this.prisma.service.findMany({
      where: { businessId, ...(includeInactive ? {} : { active: true }) },
      orderBy: { name: 'asc' },
    });
  }

  createService(businessId: string, dto: CreateServiceDto) {
    return this.prisma.service.create({
      data: {
        id: newId(),
        businessId,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        priceCents: dto.priceCents,
        durationMinutes: dto.durationMinutes,
        active: dto.active ?? true,
        availableAtHome: dto.availableAtHome ?? true,
      },
    });
  }

  async updateService(
    businessId: string,
    serviceId: string,
    dto: UpdateServiceDto,
  ) {
    await this.getService(businessId, serviceId);
    return this.prisma.service.update({
      where: { id: serviceId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description?.trim() || null }
          : {}),
        ...(dto.priceCents !== undefined ? { priceCents: dto.priceCents } : {}),
        ...(dto.durationMinutes !== undefined
          ? { durationMinutes: dto.durationMinutes }
          : {}),
        ...(dto.active !== undefined ? { active: dto.active } : {}),
        ...(dto.availableAtHome !== undefined
          ? { availableAtHome: dto.availableAtHome }
          : {}),
      },
    });
  }

  /** Services with bookings are hidden instead of deleted, to keep history. */
  async removeService(businessId: string, serviceId: string) {
    await this.getService(businessId, serviceId);
    const used = await this.prisma.booking.count({ where: { serviceId } });
    if (used > 0) {
      await this.prisma.service.update({
        where: { id: serviceId },
        data: { active: false },
      });
      return { deleted: false, hidden: true };
    }
    await this.prisma.service.delete({ where: { id: serviceId } });
    return { deleted: true, hidden: false };
  }

  private async getService(businessId: string, serviceId: string) {
    const service = await this.prisma.service.findFirst({
      where: { id: serviceId, businessId },
    });
    if (service === null) throw new NotFoundException('Service not found.');
    return service;
  }

  // ─── Opening hours and capacity ────────────────────────────────────────

  async getSettings(businessId: string) {
    const [business, hours] = await Promise.all([
      this.prisma.business.findUnique({
        where: { id: businessId },
        select: {
          bookingCapacity: true,
          bookingRequiresPayment: true,
          homeServiceEnabled: true,
          homeServiceTravelMinutes: true,
          homeServiceAreas: true,
        },
      }),
      this.prisma.openingHours.findMany({ where: { businessId } }),
    ]);
    if (business === null) throw new NotFoundException('Business not found.');
    const byDay = new Map(hours.map((h) => [h.weekday, h]));
    return {
      capacity: business.bookingCapacity,
      requiresPayment: business.bookingRequiresPayment,
      homeService: {
        enabled: business.homeServiceEnabled,
        travelMinutes: business.homeServiceTravelMinutes,
        areas: parseHomeAreas(business.homeServiceAreas),
      },
      hours: WEEKDAYS.map((name, weekday) => {
        const row = byDay.get(weekday);
        return {
          weekday,
          name,
          open: row !== undefined,
          opensAt: row !== undefined ? formatClock(row.opensAt) : null,
          closesAt: row !== undefined ? formatClock(row.closesAt) : null,
        };
      }),
    };
  }

  async updateSettings(businessId: string, dto: UpdateBookingSettingsDto) {
    const rows: Array<{ weekday: number } & DayHours> = [];
    for (const day of dto.hours ?? []) {
      if (!day.open) continue;
      const opensAt = parseClock(day.opensAt ?? '');
      const closesAt = parseClock(day.closesAt ?? '');
      if (opensAt === null || closesAt === null || closesAt <= opensAt) {
        throw new BadRequestException(
          `${WEEKDAYS[day.weekday]}: closing time must be after opening time (HH:MM).`,
        );
      }
      rows.push({ weekday: day.weekday, opensAt, closesAt });
    }

    const areas = dto.homeServiceAreas?.map((a) => ({
      area: a.area.trim(),
      feeCents: a.feeCents,
    }));
    if (areas !== undefined) {
      const names = areas.map((a) => a.area.toLowerCase());
      if (names.some((n) => n.length === 0)) {
        throw new BadRequestException('Give every home service area a name.');
      }
      if (new Set(names).size !== names.length) {
        throw new BadRequestException(
          'Each home service area can only be listed once.',
        );
      }
    }
    if (
      dto.homeServiceEnabled === true &&
      areas !== undefined &&
      areas.length === 0
    ) {
      throw new BadRequestException(
        'Add at least one area you travel to, with its fee, to offer home service.',
      );
    }

    const businessData: Prisma.BusinessUpdateInput = {
      ...(dto.capacity !== undefined ? { bookingCapacity: dto.capacity } : {}),
      ...(dto.requiresPayment !== undefined
        ? { bookingRequiresPayment: dto.requiresPayment }
        : {}),
      ...(dto.homeServiceEnabled !== undefined
        ? { homeServiceEnabled: dto.homeServiceEnabled }
        : {}),
      ...(dto.homeServiceTravelMinutes !== undefined
        ? { homeServiceTravelMinutes: dto.homeServiceTravelMinutes }
        : {}),
      ...(areas !== undefined
        ? { homeServiceAreas: areas as unknown as Prisma.InputJsonValue }
        : {}),
    };

    await this.prisma.$transaction(async (tx) => {
      if (Object.keys(businessData).length > 0) {
        await tx.business.update({
          where: { id: businessId },
          data: businessData,
        });
      }
      if (dto.hours !== undefined) {
        await tx.openingHours.deleteMany({ where: { businessId } });
        if (rows.length > 0) {
          await tx.openingHours.createMany({
            data: rows.map((row) => ({ id: newId(), businessId, ...row })),
          });
        }
      }
    });
    return this.getSettings(businessId);
  }

  // ─── Availability and booking ──────────────────────────────────────────

  /** Free start times for a service on a date ("YYYY-MM-DD"). */
  async availability(
    businessId: string,
    serviceId: string,
    dateText: string,
    now: Date = new Date(),
    atHome = false,
  ) {
    const day = parseDate(dateText);
    if (day === null) {
      throw new BadRequestException('Use a date like 2026-11-25.');
    }
    const service = await this.getService(businessId, serviceId);
    if (!service.active) throw new NotFoundException('Service not found.');
    const travelMinutes = atHome
      ? (await this.homeServiceFor(businessId, service)).travelMinutes
      : 0;
    const { hours, capacity, existing } = await this.dayContext(
      this.prisma,
      businessId,
      day,
    );
    const slots = availableSlots({
      day,
      durationMinutes: service.durationMinutes,
      bufferMinutes: travelMinutes,
      hours,
      capacity,
      existing,
      now,
    });
    return {
      service: summarizeService(service),
      date: dateText,
      atHome,
      weekday: WEEKDAYS[day.getUTCDay()],
      open: hours !== null,
      opensAt: hours !== null ? formatClock(hours.opensAt) : null,
      closesAt: hours !== null ? formatClock(hours.closesAt) : null,
      slots: slots.map((s) => formatDateTime(s).slice(11)),
    };
  }

  /**
   * Book a slot. A per-business lock serialises bookings so two customers
   * can't take the last free chair at the same moment.
   */
  async book(input: {
    businessId: string;
    customerId: string;
    serviceId: string;
    startsAt: string;
    note?: string;
    /** Set for a home visit. */
    home?: HomeVisitInput;
    /** Where to look for a location the customer shared. */
    conversationId?: string;
    now?: Date;
  }) {
    const startsAt = parseDateTime(input.startsAt);
    if (startsAt === null) {
      throw new BadRequestException('Use a time like 2026-11-25T10:30.');
    }
    const service = await this.getService(input.businessId, input.serviceId);
    if (!service.active) throw new NotFoundException('Service not found.');
    const now = input.now ?? new Date();
    const home =
      input.home !== undefined
        ? await this.resolveHomeVisit(input.businessId, service, input.home, {
            conversationId: input.conversationId,
            now,
          })
        : null;

    const settings = await this.prisma.business.findUnique({
      where: { id: input.businessId },
      select: { bookingRequiresPayment: true },
    });
    const requiresPayment = settings?.bookingRequiresPayment ?? false;

    const booking = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${input.businessId}))`;
      await this.assertCustomerMayBook(
        tx,
        input.businessId,
        input.customerId,
        now,
      );
      const { hours, capacity, existing } = await this.dayContext(
        tx,
        input.businessId,
        startsAt,
      );
      const problem = checkSlot({
        startsAt,
        durationMinutes: service.durationMinutes,
        bufferMinutes: home?.travelMinutes ?? 0,
        hours,
        capacity,
        existing,
        now,
      });
      if (problem !== null) {
        throw new BadRequestException(SLOT_PROBLEM_MESSAGES[problem]);
      }
      const booking = await tx.booking.create({
        data: {
          id: newId(),
          businessId: input.businessId,
          serviceId: service.id,
          customerId: input.customerId,
          startsAt,
          endsAt: new Date(
            startsAt.getTime() + service.durationMinutes * 60_000,
          ),
          priceCents: service.priceCents,
          currency: service.currency,
          note: input.note?.trim().slice(0, 500) || null,
          // Shops that require it hold the time until it is paid in full.
          status: requiresPayment
            ? BookingStatus.PENDING_PAYMENT
            : BookingStatus.CONFIRMED,
          ...(home !== null
            ? {
                atHome: true,
                homeArea: home.area.area,
                homeAddress: home.address,
                homeLatitude: home.location?.latitude ?? null,
                homeLongitude: home.location?.longitude ?? null,
                homeMapUrl: home.location?.mapUrl ?? null,
                homeFeeCents: home.area.feeCents,
                travelMinutes: home.travelMinutes,
              }
            : {}),
        },
      });
      return { ...booking, service };
    });

    if (!requiresPayment) return { ...booking, payment: null };
    try {
      const payment = await this.payments.createForBooking(booking);
      return { ...booking, payment };
    } catch (error) {
      // No way to pay means no hold: give the time back.
      await this.prisma.booking.update({
        where: { id: booking.id },
        data: { status: BookingStatus.CANCELLED },
      });
      throw error;
    }
  }

  /** This customer's upcoming bookings: confirmed, or held awaiting payment. */
  customerBookings(businessId: string, customerId: string, now = new Date()) {
    return this.prisma.booking.findMany({
      where: {
        businessId,
        customerId,
        status: { in: ACTIVE_BOOKING_STATUSES },
        endsAt: { gt: now },
      },
      include: { service: true, payment: true },
      orderBy: { startsAt: 'asc' },
    });
  }

  /** Dashboard list, from a day onwards (default: today). */
  async listBookings(businessId: string, fromText?: string, now = new Date()) {
    const from =
      (fromText !== undefined ? parseDate(fromText) : null) ?? startOfDay(now);
    const bookings = await this.prisma.booking.findMany({
      where: { businessId, startsAt: { gte: from } },
      include: {
        service: { select: { id: true, name: true } },
        customer: { select: { id: true, name: true, phone: true } },
      },
      orderBy: { startsAt: 'asc' },
      take: 200,
    });
    return bookings.map((booking) => ({
      ...booking,
      mapUrl: booking.atHome ? mapsLink(booking) : null,
    }));
  }

  /**
   * Cancel a booking. When the customer cancels, `customerId` limits it to
   * their own bookings; when the shop cancels, the customer is told on WhatsApp.
   */
  async cancel(
    businessId: string,
    bookingId: string,
    by: { customerId: string } | 'shop',
  ) {
    const booking = await this.prisma.booking.findFirst({
      where: {
        id: bookingId,
        businessId,
        ...(by === 'shop' ? {} : { customerId: by.customerId }),
      },
      include: {
        service: true,
        customer: true,
        business: { select: { name: true, whatsappPhoneNumberId: true } },
      },
    });
    if (booking === null) throw new NotFoundException('Booking not found.');
    if (booking.status === BookingStatus.CANCELLED) return booking;
    if (by !== 'shop') assertCustomerMayCancel(booking, new Date());
    if (booking.status === BookingStatus.PENDING_PAYMENT) {
      await this.payments.cancelForBooking(booking.id);
    }

    const updated = await this.prisma.booking.update({
      where: { id: bookingId },
      data: {
        status: BookingStatus.CANCELLED,
        cancelReason:
          by === 'shop'
            ? BookingCancelReason.SHOP
            : BookingCancelReason.CUSTOMER,
        cancelledAt: new Date(),
      },
      include: { service: true },
    });

    if (by === 'shop' && booking.business.whatsappPhoneNumberId !== null) {
      const when = formatDateTime(booking.startsAt).replace('T', ' at ');
      try {
        await this.whatsapp.sendText({
          phoneNumberId: booking.business.whatsappPhoneNumberId,
          to: booking.customer.phone,
          body: `Sorry, ${booking.business.name} had to cancel your ${booking.service.name} booking on ${when}. Message us here and we will find you another time.`,
        });
      } catch (error) {
        // Outside WhatsApp's 24-hour window this can fail; the cancel still stands.
        this.logger.warn(
          { bookingId, err: error instanceof Error ? error.message : error },
          'Could not notify customer about cancelled booking',
        );
      }
    }
    return updated;
  }

  /** Stop one customer tying up the diary (see booking-limits.ts). */
  private async assertCustomerMayBook(
    db: Prisma.TransactionClient,
    businessId: string,
    customerId: string,
    now: Date,
  ): Promise<void> {
    const since = new Date(
      now.getTime() - BOOKING_LIMITS.cancellationWindowDays * DAY_MS,
    );
    const [unpaid, upcoming, cancelled] = await Promise.all([
      db.booking.count({
        where: {
          businessId,
          customerId,
          status: BookingStatus.PENDING_PAYMENT,
        },
      }),
      db.booking.count({
        where: {
          businessId,
          customerId,
          status: { in: ACTIVE_BOOKING_STATUSES },
          endsAt: { gt: now },
        },
      }),
      db.booking.count({
        where: {
          businessId,
          customerId,
          cancelReason: {
            in: [BookingCancelReason.CUSTOMER, BookingCancelReason.UNPAID],
          },
          cancelledAt: { gte: since },
        },
      }),
    ]);
    if (cancelled >= BOOKING_LIMITS.recentCancellations) {
      throw new BadRequestException(BOOKING_LIMIT_MESSAGES.recentCancellations);
    }
    if (unpaid >= BOOKING_LIMITS.unpaidHolds) {
      throw new BadRequestException(BOOKING_LIMIT_MESSAGES.unpaidHold);
    }
    if (upcoming >= BOOKING_LIMITS.upcoming) {
      throw new BadRequestException(BOOKING_LIMIT_MESSAGES.upcoming);
    }
  }

  private async dayContext(
    db: Prisma.TransactionClient | PrismaService,
    businessId: string,
    anyTimeThatDay: Date,
  ) {
    const day = startOfDay(anyTimeThatDay);
    const [business, hoursRow, bookings] = await Promise.all([
      db.business.findUnique({
        where: { id: businessId },
        select: { bookingCapacity: true },
      }),
      db.openingHours.findUnique({
        where: {
          businessId_weekday: { businessId, weekday: day.getUTCDay() },
        },
      }),
      db.booking.findMany({
        where: {
          businessId,
          status: { in: ACTIVE_BOOKING_STATUSES },
          // Widened so a home visit's travel time spilling into this day counts.
          startsAt: {
            lt: new Date(day.getTime() + DAY_MS + MAX_TRAVEL_MINUTES * 60_000),
          },
          endsAt: { gt: new Date(day.getTime() - MAX_TRAVEL_MINUTES * 60_000) },
        },
        select: { startsAt: true, endsAt: true, travelMinutes: true },
      }),
    ]);
    return {
      capacity: business?.bookingCapacity ?? 1,
      hours:
        hoursRow === null
          ? null
          : { opensAt: hoursRow.opensAt, closesAt: hoursRow.closesAt },
      existing: bookings.map(occupiedRange),
    };
  }

  // ─── Home visits ───────────────────────────────────────────────────────

  /** What the AI needs to offer home visits; null when the shop doesn't. */
  async homeServiceInfo(businessId: string) {
    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      select: {
        homeServiceEnabled: true,
        homeServiceTravelMinutes: true,
        homeServiceAreas: true,
      },
    });
    if (business === null || !business.homeServiceEnabled) return null;
    const areas = parseHomeAreas(business.homeServiceAreas);
    if (areas.length === 0) return null;
    return { travelMinutes: business.homeServiceTravelMinutes, areas };
  }

  private async homeServiceFor(
    businessId: string,
    service: { name: string; availableAtHome: boolean },
  ): Promise<{ travelMinutes: number; areas: HomeServiceArea[] }> {
    const info = await this.homeServiceInfo(businessId);
    if (info === null) {
      throw new BadRequestException('This shop does not offer home visits.');
    }
    if (!service.availableAtHome) {
      throw new BadRequestException(
        `${service.name} is only available at the shop, not as a home visit.`,
      );
    }
    return info;
  }

  /**
   * Area, fee and where to go for a home visit. The fee always comes from
   * the shop's own settings. Without coordinates from the AI, the latest
   * location the customer shared in this chat (pin or map link) is used.
   */
  private async resolveHomeVisit(
    businessId: string,
    service: { name: string; availableAtHome: boolean },
    home: HomeVisitInput,
    ctx: { conversationId?: string; now: Date },
  ) {
    const info = await this.homeServiceFor(businessId, service);
    const area = findHomeArea(info.areas, home.area);
    if (area === undefined) {
      throw new BadRequestException(
        `The shop doesn't travel to "${home.area}". Areas served: ${info.areas.map((a) => a.area).join(', ')}.`,
      );
    }

    let location: SharedLocation | null =
      home.latitude !== undefined && home.longitude !== undefined
        ? { latitude: home.latitude, longitude: home.longitude }
        : null;
    if (location === null && ctx.conversationId !== undefined) {
      location = await this.latestSharedLocation(ctx.conversationId, ctx.now);
    }

    const address =
      [home.address?.trim(), location?.label]
        .filter((part): part is string => part !== undefined && part !== '')
        .join(' · ')
        .slice(0, 500) || null;
    if (address === null && location === null) {
      throw new BadRequestException(
        'Ask the customer for their address or a landmark, or to share their location on WhatsApp, before booking a home visit.',
      );
    }
    return { area, address, location, travelMinutes: info.travelMinutes };
  }

  private async latestSharedLocation(
    conversationId: string,
    now: Date,
  ): Promise<SharedLocation | null> {
    const messages = await this.prisma.message.findMany({
      where: {
        conversationId,
        direction: MessageDirection.INBOUND,
        createdAt: { gte: new Date(now.getTime() - LOCATION_LOOKBACK_MS) },
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: { body: true, rawPayload: true },
    });
    for (const message of messages) {
      const location = locationFromMessage(message);
      if (location !== null) return location;
    }
    return null;
  }
}

export function summarizeService(service: {
  id: string;
  name: string;
  description: string | null;
  priceCents: number;
  currency: string;
  durationMinutes: number;
  availableAtHome?: boolean;
}) {
  return {
    id: service.id,
    name: service.name,
    description: service.description,
    priceCents: service.priceCents,
    currency: service.currency,
    durationMinutes: service.durationMinutes,
    ...(service.availableAtHome !== undefined
      ? { availableAtHome: service.availableAtHome }
      : {}),
  };
}
