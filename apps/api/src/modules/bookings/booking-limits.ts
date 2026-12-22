import { BadRequestException } from '@nestjs/common';
import { BookingStatus } from '../../generated/prisma/client';

/**
 * Limits on what a customer can do in chat, so one person can't tie up a
 * shop's diary by booking and cancelling over and over. The shop itself
 * (dashboard) is never limited.
 *
 * The messages go to the assistant as tool errors: each says what to tell
 * the customer and, where the shop has to step in, to call requestHumanSupport.
 */
export const BOOKING_LIMITS = {
  /** Bookings waiting for payment at once (each one holds a time). */
  unpaidHolds: 1,
  /** Upcoming bookings (confirmed or held) per customer per shop. */
  upcoming: 3,
  /** Customer cancellations plus unpaid holds that ran out ... */
  recentCancellations: 3,
  /** ... within this many days, before new bookings need the shop. */
  cancellationWindowDays: 7,
  /** No cancelling in chat this close to the appointment. */
  cancelCutoffHours: 2,
} as const;

export const BOOKING_LIMIT_MESSAGES = {
  unpaidHold:
    'The customer already has a booking waiting for payment. Ask them to pay for that one with its link, or cancel it, before booking another.',
  upcoming: `The customer already has ${BOOKING_LIMITS.upcoming} upcoming bookings here, which is the most allowed. They can book again after one of them, or cancel one first.`,
  recentCancellations: `The customer cancelled or did not pay for ${BOOKING_LIMITS.recentCancellations} bookings in the last ${BOOKING_LIMITS.cancellationWindowDays} days, so new bookings have to be arranged by the shop. Tell them politely, then call requestHumanSupport.`,
  paid: 'This booking is already paid, so only the shop can cancel or move it (and arrange any refund). Tell the customer, then call requestHumanSupport.',
  tooLate: `The appointment is less than ${BOOKING_LIMITS.cancelCutoffHours} hours away, so it can no longer be cancelled in chat. Tell the customer, then call requestHumanSupport so the shop can help.`,
} as const;

/** A customer cancelling in chat: not a paid booking, not at the last minute. */
export function assertCustomerMayCancel(
  booking: { status: BookingStatus; paidAt: Date | null; startsAt: Date },
  now: Date,
): void {
  // An unpaid hold can always be given back.
  if (booking.status === BookingStatus.PENDING_PAYMENT) return;
  if (booking.paidAt !== null) {
    throw new BadRequestException(BOOKING_LIMIT_MESSAGES.paid);
  }
  const cutoff = BOOKING_LIMITS.cancelCutoffHours * 60 * 60 * 1000;
  if (booking.startsAt.getTime() - now.getTime() < cutoff) {
    throw new BadRequestException(BOOKING_LIMIT_MESSAGES.tooLate);
  }
}
