'use client';

import { useActionState, useState } from 'react';
import { keepValuesOnSubmit } from '@/lib/forms';
import { saveBookingSettings, type FormState } from '@/lib/actions/bookings';
import type { BookingSettings } from '@/lib/types';

const initial: FormState = { error: null, savedAt: null };

type AreaRow = { area: string; feeGmd: string };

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
  const [homeEnabled, setHomeEnabled] = useState(settings.homeService.enabled);
  const [areas, setAreas] = useState<AreaRow[]>(
    settings.homeService.areas.length > 0
      ? settings.homeService.areas.map((a) => ({
          area: a.area,
          feeGmd: String(a.feeCents / 100),
        }))
      : [{ area: '', feeGmd: '' }],
  );
  const updateArea = (index: number, patch: Partial<AreaRow>) =>
    setAreas((rows) =>
      rows.map((row, i) => (i === index ? { ...row, ...patch } : row)),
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

      <fieldset className="booking-settings__home">
        <legend className="label">Payment</legend>
        <label className="product-edit__toggle">
          <input
            type="checkbox"
            name="requiresPayment"
            defaultChecked={settings.requiresPayment}
          />
          Customers must pay in full to confirm a booking
        </label>
        <p className="admin-muted whatsapp-connect__hint">
          The time is held while they pay with the link Ordify sends, and
          released if they don&apos;t pay in time. Home-visit fees are included.
        </p>
      </fieldset>

      <fieldset className="booking-settings__home">
        <legend className="label">Home service</legend>
        <label className="product-edit__toggle">
          <input
            type="checkbox"
            name="homeServiceEnabled"
            checked={homeEnabled}
            onChange={(event) => setHomeEnabled(event.target.checked)}
          />
          I also visit customers at home
        </label>

        {homeEnabled ? (
          <>
            <div>
              <label className="label" htmlFor="home-travel">
                Travel time before and after each visit (minutes)
              </label>
              <input
                className="input booking-settings__capacity"
                id="home-travel"
                name="homeServiceTravelMinutes"
                type="number"
                min="0"
                max="180"
                step="5"
                defaultValue={settings.homeService.travelMinutes}
              />
              <p className="admin-muted whatsapp-connect__hint">
                This time is kept free so you are not booked at the shop while
                travelling.
              </p>
            </div>

            <div className="booking-settings__areas">
              <p className="label">Areas you travel to and your fee</p>
              {areas.map((row, index) => (
                <div key={index} className="booking-settings__area">
                  <input
                    className="input"
                    aria-label={`Area ${index + 1}`}
                    placeholder="Area, e.g. Kololi"
                    maxLength={100}
                    value={row.area}
                    onChange={(event) =>
                      updateArea(index, { area: event.target.value })
                    }
                  />
                  <div className="booking-settings__fee">
                    <span className="admin-muted">D</span>
                    <input
                      className="input"
                      aria-label={`Home visit fee for area ${index + 1}, in dalasis`}
                      placeholder="100"
                      inputMode="decimal"
                      value={row.feeGmd}
                      onChange={(event) =>
                        updateArea(index, { feeGmd: event.target.value })
                      }
                    />
                  </div>
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() =>
                      setAreas((rows) => rows.filter((_, i) => i !== index))
                    }
                  >
                    Remove
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="btn-outline booking-settings__add-area"
                onClick={() =>
                  setAreas((rows) => [...rows, { area: '', feeGmd: '' }])
                }
              >
                Add an area
              </button>
              <p className="admin-muted whatsapp-connect__hint">
                The fee is added to the service price. Customers in other areas
                are passed to you to arrange. Mark which services can be done at
                home on the Services page.
              </p>
            </div>
          </>
        ) : null}
        <input
          type="hidden"
          name="homeServiceAreas"
          value={JSON.stringify(
            areas.filter(
              (row) => row.area.trim() !== '' || row.feeGmd.trim() !== '',
            ),
          )}
        />
      </fieldset>

      {state.error !== null ? (
        <p role="alert" className="whatsapp-connect__error">
          {state.error}
        </p>
      ) : null}
      <button type="submit" className="btn-primary" disabled={pending}>
        {pending
          ? 'Saving…'
          : state.savedAt !== null
            ? 'Saved'
            : 'Save settings'}
      </button>
    </form>
  );
}
