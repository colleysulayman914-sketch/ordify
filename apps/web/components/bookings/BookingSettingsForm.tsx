'use client';

import { useActionState } from 'react';
import { keepValuesOnSubmit } from '@/lib/forms';
import { saveBookingSettings, type FormState } from '@/lib/actions/bookings';
import type { BookingSettings } from '@/lib/types';

const initial: FormState = { error: null, savedAt: null };

export function BookingSettingsForm({
  businessId,
  settings,
}: {
  businessId: string;
  settings: BookingSettings;
}) {
  const [state, action, pending] = useActionState(
    saveBookingSettings.bind(null, businessId),
    initial,
  );

  return (
    <form onSubmit={keepValuesOnSubmit(action)} className="booking-settings">
      <div>
        <label className="label" htmlFor="booking-capacity">
          Customers you can serve at the same time
        </label>
        <input
          className="input booking-settings__capacity"
          id="booking-capacity"
          name="capacity"
          type="number"
          min="1"
          max="100"
          defaultValue={settings.capacity}
          required
        />
        <p className="admin-muted whatsapp-connect__hint">
          For example, the number of barber chairs. A time is full when this
          many bookings overlap.
        </p>
      </div>

      <fieldset className="booking-settings__hours">
        <legend className="label">Opening hours (Gambia time)</legend>
        {settings.hours.map((day) => (
          <div key={day.weekday} className="booking-settings__day">
            <label className="product-edit__toggle booking-settings__dayname">
              <input
                type="checkbox"
                name={`open-${day.weekday}`}
                defaultChecked={day.open}
              />
              {day.name}
            </label>
            <input
              className="input"
              type="time"
              step="1800"
              name={`opens-${day.weekday}`}
              aria-label={`${day.name} opens`}
              defaultValue={day.opensAt ?? '09:00'}
            />
            <span className="admin-muted">to</span>
            <input
              className="input"
              type="time"
              step="1800"
              name={`closes-${day.weekday}`}
              aria-label={`${day.name} closes`}
              defaultValue={day.closesAt ?? '18:00'}
            />
          </div>
        ))}
        <p className="admin-muted whatsapp-connect__hint">
          Unticked days are closed. Appointments start every 30 minutes.
        </p>
      </fieldset>

      {state.error !== null ? (
        <p role="alert" className="whatsapp-connect__error">
          {state.error}
        </p>
      ) : null}
      <button type="submit" className="btn-primary" disabled={pending}>
        {pending ? 'Saving…' : state.savedAt !== null ? 'Saved' : 'Save hours'}
      </button>
    </form>
  );
}
