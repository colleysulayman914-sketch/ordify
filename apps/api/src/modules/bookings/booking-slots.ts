/**
 * Pure scheduling rules for appointment bookings.
 *
 * All shop times are Gambia time (Africa/Banjul), which is UTC+0 all year
 * with no daylight saving, so local wall-clock time equals UTC here.
 */

/** Appointments start on this grid, e.g. 09:00, 09:30, 10:00. */
export const SLOT_STEP_MINUTES = 30;
/** How far ahead customers can book. */
export const MAX_DAYS_AHEAD = 60;

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

export interface DayHours {
  /** Minutes after midnight. */
  opensAt: number;
  closesAt: number;
}

export interface TimeRange {
  startsAt: Date;
  endsAt: Date;
}

/** The time a booking keeps a chair busy, including home visit travel. */
export function occupiedRange(booking: {
  startsAt: Date;
  endsAt: Date;
  travelMinutes?: number;
}): TimeRange {
  const travel = (booking.travelMinutes ?? 0) * MINUTE_MS;
  return {
    startsAt: new Date(booking.startsAt.getTime() - travel),
    endsAt: new Date(booking.endsAt.getTime() + travel),
  };
}

/** "2026-11-25" → midnight that day, or null when not a real date. */
export function parseDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (match === null) return null;
  const date = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])),
  );
  return date.toISOString().startsWith(value.trim()) ? date : null;
}

/** "2026-11-25T10:30" (optionally with seconds/Z) → that moment, or null. */
export function parseDateTime(value: string): Date | null {
  const match =
    /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):(\d{2})(?::00(?:\.000)?)?Z?$/.exec(
      value.trim(),
    );
  if (match === null) return null;
  const day = parseDate(match[1]);
  const hours = Number(match[2]);
  const minutes = Number(match[3]);
  if (day === null || hours > 23 || minutes > 59) return null;
  return new Date(day.getTime() + (hours * 60 + minutes) * MINUTE_MS);
}

/** Date → "2026-11-25T10:30" in Gambia time. */
export function formatDateTime(date: Date): string {
  return date.toISOString().slice(0, 16);
}

/** Date → "2026-11-25". */
export function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function startOfDay(date: Date): Date {
  return new Date(Math.floor(date.getTime() / DAY_MS) * DAY_MS);
}

/** Minutes after midnight, Gambia time. */
export function minuteOfDay(date: Date): number {
  return Math.round((date.getTime() - startOfDay(date).getTime()) / MINUTE_MS);
}

/** "09:00" → 540, or null. "24:00" is allowed as end of day. */
export function parseClock(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (match === null) return null;
  const minutes = Number(match[1]) * 60 + Number(match[2]);
  return Number(match[2]) < 60 && minutes <= 24 * 60 ? minutes : null;
}

/** 540 → "09:00". */
export function formatClock(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function overlaps(a: TimeRange, b: TimeRange): boolean {
  return a.startsAt < b.endsAt && b.startsAt < a.endsAt;
}

/**
 * Whether one more appointment fits in [startsAt, endsAt): the most bookings
 * running at the same moment inside that range must stay below capacity.
 */
export function hasCapacity(
  range: TimeRange,
  existing: TimeRange[],
  capacity: number,
): boolean {
  const relevant = existing.filter((b) => overlaps(b, range));
  if (relevant.length < capacity) return true;
  // Count concurrency at each booking start inside the range (and at its start).
  const points = [
    range.startsAt,
    ...relevant
      .map((b) => b.startsAt)
      .filter((t) => t > range.startsAt && t < range.endsAt),
  ];
  return points.every(
    (t) =>
      relevant.filter((b) => b.startsAt <= t && t < b.endsAt).length < capacity,
  );
}

export type SlotProblem =
  'past' | 'too_far' | 'closed' | 'outside_hours' | 'off_grid' | 'full';

/**
 * Why a requested start time can't be booked, or null when it can.
 * `bufferMinutes` (travel for a home visit) keeps a chair busy before and
 * after the appointment; the appointment itself must be within opening hours.
 */
export function checkSlot(input: {
  startsAt: Date;
  durationMinutes: number;
  bufferMinutes?: number;
  hours: DayHours | null;
  capacity: number;
  existing: TimeRange[];
  now: Date;
}): SlotProblem | null {
  const { startsAt, durationMinutes, hours, capacity, existing, now } = input;
  const buffer = (input.bufferMinutes ?? 0) * MINUTE_MS;
  if (startsAt.getTime() <= now.getTime()) return 'past';
  if (startsAt.getTime() - now.getTime() > MAX_DAYS_AHEAD * DAY_MS) {
    return 'too_far';
  }
  if (hours === null) return 'closed';
  const start = minuteOfDay(startsAt);
  if (start % SLOT_STEP_MINUTES !== 0) return 'off_grid';
  if (start < hours.opensAt || start + durationMinutes > hours.closesAt) {
    return 'outside_hours';
  }
  const range = {
    startsAt: new Date(startsAt.getTime() - buffer),
    endsAt: new Date(startsAt.getTime() + durationMinutes * MINUTE_MS + buffer),
  };
  return hasCapacity(range, existing, capacity) ? null : 'full';
}

/** Every bookable start time on a day, in order. */
export function availableSlots(input: {
  day: Date;
  durationMinutes: number;
  bufferMinutes?: number;
  hours: DayHours | null;
  capacity: number;
  existing: TimeRange[];
  now: Date;
}): Date[] {
  const { day, durationMinutes, hours } = input;
  if (hours === null) return [];
  const midnight = startOfDay(day).getTime();
  const first =
    Math.ceil(hours.opensAt / SLOT_STEP_MINUTES) * SLOT_STEP_MINUTES;
  const slots: Date[] = [];
  for (
    let minute = first;
    minute + durationMinutes <= hours.closesAt;
    minute += SLOT_STEP_MINUTES
  ) {
    const startsAt = new Date(midnight + minute * MINUTE_MS);
    if (checkSlot({ ...input, startsAt }) === null) slots.push(startsAt);
  }
  return slots;
}

export const SLOT_PROBLEM_MESSAGES: Record<SlotProblem, string> = {
  past: 'That time has already passed.',
  too_far: `Bookings can only be made up to ${MAX_DAYS_AHEAD} days ahead.`,
  closed: 'The shop is closed that day.',
  outside_hours: 'That time is outside opening hours.',
  off_grid: `Appointments start every ${SLOT_STEP_MINUTES} minutes, e.g. 10:00 or 10:30.`,
  full: 'That time is fully booked.',
};
