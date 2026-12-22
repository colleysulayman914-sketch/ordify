import Link from 'next/link';
import { BookingSettingsForm } from '@/components/bookings/BookingSettingsForm';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { cancelBooking } from '@/lib/actions/bookings';
import { apiFetch } from '@/lib/api';
import { requireActiveSubscription } from '@/lib/subscription-guard';
import type { BookingRow, BookingSettings } from '@/lib/types';

type PageProps = {
  params: Promise<{ businessId: string }>;
};

// Shop times are Gambia time (UTC+0), so format in that zone.
const TIME_ZONE = 'Africa/Banjul';

function dayLabel(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', {
    timeZone: TIME_ZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

function timeLabel(iso: string) {
  return new Date(iso).toLocaleTimeString('en-GB', {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default async function BookingsPage({ params }: PageProps) {
  const { businessId } = await params;
  await requireActiveSubscription(businessId);
  const [bookings, settings] = await Promise.all([
    apiFetch<BookingRow[]>(`/businesses/${businessId}/bookings`),
    apiFetch<BookingSettings>(`/businesses/${businessId}/booking-settings`),
  ]);

  const byDay = new Map<string, BookingRow[]>();
  for (const booking of bookings) {
    const key = dayLabel(booking.startsAt);
    byDay.set(key, [...(byDay.get(key) ?? []), booking]);
  }
  const hasHours = settings.hours.some((day) => day.open);

  return (
    <div>
      <PageHeader
        title="Bookings"
        crumbs={[
          { label: 'Dashboard', href: `/businesses/${businessId}` },
          { label: 'Bookings' },
        ]}
      />
      <div className="admin-main">
        <div className="admin-panels-grid">
          <section className="admin-panel">
            <div className="admin-panel__head">
              <h2 className="admin-panel__title">Upcoming appointments</h2>
            </div>
            <div className="admin-panel__body">
              {!hasHours ? (
                <p className="admin-muted">
                  Set your opening hours first; customers can only book when
                  you&apos;re open.
                </p>
              ) : null}
              {bookings.length === 0 ? (
                <p className="admin-muted">
                  No bookings yet. Customers book over WhatsApp once you&apos;ve
                  added <Link href={`/businesses/${businessId}/services`}>services</Link>{' '}
                  and opening hours.
                </p>
              ) : (
                [...byDay.entries()].map(([day, rows]) => (
                  <div key={day} className="booking-day">
                    <h3 className="booking-day__title">{day}</h3>
                    <ul className="booking-day__list">
                      {rows.map((booking) => (
                        <li
                          key={booking.id}
                          className={`booking-item${
                            booking.status === 'CANCELLED'
                              ? ' booking-item--cancelled'
                              : ''
                          }`}
                        >
                          <span className="booking-item__time">
                            {timeLabel(booking.startsAt)}–
                            {timeLabel(booking.endsAt)}
                          </span>
                          <span className="booking-item__main">
                            <strong>
                              {booking.service.name}
                              {booking.status === 'PENDING_PAYMENT' ? (
                                <span className="booking-item__home booking-item__unpaid">
                                  Awaiting payment
                                </span>
                              ) : null}
                              {booking.atHome ? (
                                <span className="booking-item__home">
                                  Home visit
                                </span>
                              ) : null}
                            </strong>
                            <span className="admin-muted">
                              {booking.customer.name ?? 'Customer'} · +
                              {booking.customer.phone} · D
                              {(
                                (booking.priceCents + booking.homeFeeCents) /
                                100
                              ).toFixed(2)}
                              {booking.atHome && booking.homeFeeCents > 0
                                ? ` (incl. D${(booking.homeFeeCents / 100).toFixed(2)} home fee)`
                                : ''}
                            </span>
                            {booking.atHome ? (
                              <span className="booking-item__address">
                                {[booking.homeArea, booking.homeAddress]
                                  .filter(Boolean)
                                  .join(' · ') || 'No address given'}
                                {booking.mapUrl !== null ? (
                                  <>
                                    {' · '}
                                    <a
                                      href={booking.mapUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                    >
                                      Open in Google Maps
                                    </a>
                                  </>
                                ) : null}
                              </span>
                            ) : null}
                            {booking.note !== null ? (
                              <span className="admin-muted">
                                “{booking.note}”
                              </span>
                            ) : null}
                          </span>
                          {booking.status === 'CANCELLED' ? (
                            <span className="admin-muted">
                              {booking.cancelReason === 'CUSTOMER'
                                ? 'Cancelled by customer'
                                : booking.cancelReason === 'UNPAID'
                                  ? 'Not paid in time'
                                  : booking.cancelReason === 'SHOP'
                                    ? 'Cancelled by you'
                                    : 'Cancelled'}
                            </span>
                          ) : (
                            <form
                              action={cancelBooking.bind(
                                null,
                                businessId,
                                booking.id,
                              )}
                            >
                              <button
                                type="submit"
                                className="products-table__action"
                              >
                                Cancel
                              </button>
                            </form>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="admin-panel">
            <div className="admin-panel__head">
              <h2 className="admin-panel__title">Hours and capacity</h2>
            </div>
            <div className="admin-panel__body">
              <BookingSettingsForm businessId={businessId} settings={settings} />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
