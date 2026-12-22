import { BookingStatus } from '../../generated/prisma/client';
import { assertCustomerMayCancel } from './booking-limits';

describe('a customer cancelling in chat', () => {
  const now = new Date('2026-12-22T12:00:00Z');
  const inHours = (hours: number) =>
    new Date(now.getTime() + hours * 60 * 60 * 1000);

  it('can cancel an unpaid booking that is not about to start', () => {
    expect(() =>
      assertCustomerMayCancel(
        { status: BookingStatus.CONFIRMED, paidAt: null, startsAt: inHours(3) },
        now,
      ),
    ).not.toThrow();
  });

  it('can always give back a time held for payment', () => {
    expect(() =>
      assertCustomerMayCancel(
        {
          status: BookingStatus.PENDING_PAYMENT,
          paidAt: null,
          startsAt: inHours(1),
        },
        now,
      ),
    ).not.toThrow();
  });

  it('leaves paid bookings to the shop', () => {
    expect(() =>
      assertCustomerMayCancel(
        {
          status: BookingStatus.CONFIRMED,
          paidAt: now,
          startsAt: inHours(48),
        },
        now,
      ),
    ).toThrow('already paid');
  });

  it('cannot cancel within 2 hours of the appointment', () => {
    expect(() =>
      assertCustomerMayCancel(
        {
          status: BookingStatus.CONFIRMED,
          paidAt: null,
          startsAt: inHours(1.5),
        },
        now,
      ),
    ).toThrow('less than 2 hours away');
  });
});
