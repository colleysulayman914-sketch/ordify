import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { BookingStatus, type Prisma } from '../../generated/prisma/client';
import { newId } from '../../common/ids';
import { PrismaService } from '../../common/prisma';
import { WhatsAppClient } from '../whatsapp/whatsapp.client';
import {
  SLOT_PROBLEM_MESSAGES,
  availableSlots,
  checkSlot,
  formatClock,
  formatDateTime,
  parseClock,
  parseDate,
  parseDateTime,
  startOfDay,
  type DayHours,
} from './booking-slots';
import type {
  CreateServiceDto,
  UpdateBookingSettingsDto,
  UpdateServiceDto,
} from './dto/bookings.dto';

const DAY_MS = 24 * 60 * 60 * 1000;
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
        select: { bookingCapacity: true },
      }),
      this.prisma.openingHours.findMany({ where: { businessId } }),
    ]);
    if (business === null) throw new NotFoundException('Business not found.');
    const byDay = new Map(hours.map((h) => [h.weekday, h]));
    return {
      capacity: business.bookingCapacity,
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

    await this.prisma.$transaction(async (tx) => {
      if (dto.capacity !== undefined) {
        await tx.business.update({
          where: { id: businessId },
          data: { bookingCapacity: dto.capacity },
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
  ) {
    const day = parseDate(dateText);
    if (day === null) {
      throw new BadRequestException('Use a date like 2026-11-25.');
    }
    const service = await this.getService(businessId, serviceId);
    if (!service.active) throw new NotFoundException('Service not found.');
    const { hours, capacity, existing } = await this.dayContext(
      this.prisma,
      businessId,
      day,
    );
    const slots = availableSlots({
      day,
      durationMinutes: service.durationMinutes,
      hours,
      capacity,
      existing,
      now,
    });
    return {
      service: summarizeService(service),
      date: dateText,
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
    now?: Date;
  }) {
    const startsAt = parseDateTime(input.startsAt);
    if (startsAt === null) {
      throw new BadRequestException('Use a time like 2026-11-25T10:30.');
    }
    const service = await this.getService(input.businessId, input.serviceId);
    if (!service.active) throw new NotFoundException('Service not found.');
    const now = input.now ?? new Date();

    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${input.businessId}))`;
      const { hours, capacity, existing } = await this.dayContext(
        tx,
        input.businessId,
        startsAt,
      );
      const problem = checkSlot({
        startsAt,
        durationMinutes: service.durationMinutes,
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
        },
      });
      return { ...booking, service };
    });
  }

  /** This customer's upcoming confirmed bookings. */
  customerBookings(businessId: string, customerId: string, now = new Date()) {
    return this.prisma.booking.findMany({
      where: {
        businessId,
        customerId,
        status: BookingStatus.CONFIRMED,
        endsAt: { gt: now },
      },
      include: { service: true },
      orderBy: { startsAt: 'asc' },
    });
  }

  /** Dashboard list, from a day onwards (default: today). */
  listBookings(businessId: string, fromText?: string, now = new Date()) {
    const from =
      (fromText !== undefined ? parseDate(fromText) : null) ?? startOfDay(now);
    return this.prisma.booking.findMany({
      where: { businessId, startsAt: { gte: from } },
      include: {
        service: { select: { id: true, name: true } },
        customer: { select: { id: true, name: true, phone: true } },
      },
      orderBy: { startsAt: 'asc' },
      take: 200,
    });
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

    const updated = await this.prisma.booking.update({
      where: { id: bookingId },
      data: { status: BookingStatus.CANCELLED },
      include: { service: true },
    });

    if (by === 'shop' && booking.business.whatsappPhoneNumberId !== null) {
      const when = formatDateTime(booking.startsAt).replace('T', ' at ');
      try {
        await this.whatsapp.sendText({
          phoneNumberId: booking.business.whatsappPhoneNumberId,
          to: booking.customer.phone,
          body: `Sorry 🙏 ${booking.business.name} had to cancel your ${booking.service.name} booking on ${when}. Message us here to pick another time.`,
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
          status: BookingStatus.CONFIRMED,
          startsAt: { lt: new Date(day.getTime() + DAY_MS) },
          endsAt: { gt: day },
        },
        select: { startsAt: true, endsAt: true },
      }),
    ]);
    return {
      capacity: business?.bookingCapacity ?? 1,
      hours:
        hoursRow === null
          ? null
          : { opensAt: hoursRow.opensAt, closesAt: hoursRow.closesAt },
      existing: bookings,
    };
  }
}

export function summarizeService(service: {
  id: string;
  name: string;
  description: string | null;
  priceCents: number;
  currency: string;
  durationMinutes: number;
}) {
  return {
    id: service.id,
    name: service.name,
    description: service.description,
    priceCents: service.priceCents,
    currency: service.currency,
    durationMinutes: service.durationMinutes,
  };
}
