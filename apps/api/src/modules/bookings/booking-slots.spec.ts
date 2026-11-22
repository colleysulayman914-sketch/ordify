import {
  availableSlots,
  checkSlot,
  formatClock,
  formatDateTime,
  hasCapacity,
  parseClock,
  parseDate,
  parseDateTime,
} from './booking-slots';

const at = (iso: string) => new Date(`${iso}:00Z`);
const range = (start: string, end: string) => ({
  startsAt: at(start),
  endsAt: at(end),
});
// 09:00–12:00 on a Wednesday; "now" is the Monday before.
const hours = { opensAt: 9 * 60, closesAt: 12 * 60 };
const now = at('2026-11-23T08:00');
const day = parseDate('2026-11-25')!;

describe('booking slots', () => {
  it('parses and formats dates and clock times', () => {
    expect(parseDate('2026-11-25')?.toISOString()).toBe(
      '2026-11-25T00:00:00.000Z',
    );
    expect(parseDate('2026-02-30')).toBeNull();
    expect(parseDate('25/11/2026')).toBeNull();
    expect(formatDateTime(parseDateTime('2026-11-25T10:30')!)).toBe(
      '2026-11-25T10:30',
    );
    expect(parseDateTime('2026-11-25T25:00')).toBeNull();
    expect(parseClock('09:00')).toBe(540);
    expect(parseClock('9:30')).toBe(570);
    expect(parseClock('24:00')).toBe(1440);
    expect(parseClock('09:75')).toBeNull();
    expect(formatClock(570)).toBe('09:30');
  });

  it('lists 30-minute slots that fit before closing', () => {
    const slots = availableSlots({
      day,
      durationMinutes: 60,
      hours,
      capacity: 1,
      existing: [],
      now,
    }).map(formatDateTime);
    expect(slots).toEqual([
      '2026-11-25T09:00',
      '2026-11-25T09:30',
      '2026-11-25T10:00',
      '2026-11-25T10:30',
      '2026-11-25T11:00',
    ]);
  });

  it('removes slots that clash with bookings when the shop is full', () => {
    const slots = availableSlots({
      day,
      durationMinutes: 30,
      hours,
      capacity: 1,
      existing: [range('2026-11-25T10:00', '2026-11-25T11:00')],
      now,
    }).map((d) => formatDateTime(d).slice(11));
    expect(slots).toEqual(['09:00', '09:30', '11:00', '11:30']);
  });

  it('allows overlapping bookings up to the capacity', () => {
    const existing = [
      range('2026-11-25T10:00', '2026-11-25T11:00'),
      range('2026-11-25T10:00', '2026-11-25T10:30'),
    ];
    expect(
      hasCapacity(range('2026-11-25T10:00', '2026-11-25T10:30'), existing, 2),
    ).toBe(false);
    // Only one booking is still running at 10:30.
    expect(
      hasCapacity(range('2026-11-25T10:30', '2026-11-25T11:00'), existing, 2),
    ).toBe(true);
  });

  it('counts the busiest moment, not every overlapping booking', () => {
    // Two back-to-back bookings never overlap each other.
    const existing = [
      range('2026-11-25T09:00', '2026-11-25T09:30'),
      range('2026-11-25T09:30', '2026-11-25T10:00'),
    ];
    expect(
      hasCapacity(range('2026-11-25T09:00', '2026-11-25T10:00'), existing, 2),
    ).toBe(true);
    expect(
      hasCapacity(range('2026-11-25T09:00', '2026-11-25T10:00'), existing, 1),
    ).toBe(false);
  });

  it('explains why a time cannot be booked', () => {
    const base = { durationMinutes: 30, hours, capacity: 1, existing: [], now };
    expect(checkSlot({ ...base, startsAt: at('2026-11-22T10:00') })).toBe(
      'past',
    );
    expect(checkSlot({ ...base, startsAt: at('2027-03-01T10:00') })).toBe(
      'too_far',
    );
    expect(
      checkSlot({ ...base, hours: null, startsAt: at('2026-11-25T10:00') }),
    ).toBe('closed');
    expect(checkSlot({ ...base, startsAt: at('2026-11-25T08:30') })).toBe(
      'outside_hours',
    );
    expect(checkSlot({ ...base, startsAt: at('2026-11-25T11:45') })).toBe(
      'off_grid',
    );
    expect(checkSlot({ ...base, startsAt: at('2026-11-25T11:30') })).toBeNull();
  });

  it('has no slots on closed days', () => {
    expect(
      availableSlots({
        day,
        durationMinutes: 30,
        hours: null,
        capacity: 3,
        existing: [],
        now,
      }),
    ).toEqual([]);
  });
});
