'use client';

import { useActionState, useEffect, useRef } from 'react';
import {
  createService,
  updateService,
  type FormState,
} from '@/lib/actions/bookings';
import { keepValuesOnSubmit } from '@/lib/forms';
import type { Service } from '@/lib/types';

const initial: FormState = { error: null, savedAt: null };

/** Add a service, or edit one when `service` is given. */
export function ServiceForm({
  businessId,
  service,
  onSaved,
}: {
  businessId: string;
  service?: Service;
  onSaved?: () => void;
}) {
  const [state, action, pending] = useActionState(
    service === undefined
      ? createService.bind(null, businessId)
      : updateService.bind(null, businessId, service.id),
    initial,
  );
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.savedAt === null) return;
    if (service === undefined) formRef.current?.reset();
    onSaved?.();
    // onSaved is a fresh closure each render; only react to new saves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.savedAt]);

  const id = (field: string) => `service-${service?.id ?? 'new'}-${field}`;

  return (
    <form
      ref={formRef}
      onSubmit={keepValuesOnSubmit(action)}
      className="admin-form-grid service-form"
    >
      <div>
        <label className="label" htmlFor={id('name')}>
          Service
        </label>
        <input
          className="input"
          id={id('name')}
          name="name"
          placeholder="Haircut"
          defaultValue={service?.name}
          required
        />
      </div>
      <div>
        <label className="label" htmlFor={id('price')}>
          Price (GMD)
        </label>
        <input
          className="input"
          id={id('price')}
          name="priceGmd"
          type="number"
          min="0"
          step="0.01"
          defaultValue={service !== undefined ? service.priceCents / 100 : ''}
          required
        />
      </div>
      <div>
        <label className="label" htmlFor={id('duration')}>
          Duration (minutes)
        </label>
        <input
          className="input"
          id={id('duration')}
          name="durationMinutes"
          type="number"
          min="5"
          max="720"
          step="5"
          defaultValue={service?.durationMinutes ?? 30}
          required
        />
      </div>
      <div className="admin-form-grid__full">
        <label className="label" htmlFor={id('description')}>
          Description (optional)
        </label>
        <input
          className="input"
          id={id('description')}
          name="description"
          placeholder="e.g. Includes beard trim"
          defaultValue={service?.description ?? ''}
        />
      </div>
      <label className="admin-form-grid__full product-edit__toggle">
        <input
          type="checkbox"
          name="active"
          defaultChecked={service?.active ?? true}
        />
        Customers can book it
      </label>
      <label className="admin-form-grid__full product-edit__toggle">
        <input
          type="checkbox"
          name="availableAtHome"
          defaultChecked={service?.availableAtHome ?? true}
        />
        Can be booked as a home visit (when home service is on)
      </label>
      <div className="admin-form-grid__full">
        {state.error !== null ? (
          <p role="alert" className="whatsapp-connect__error">
            {state.error}
          </p>
        ) : null}
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? 'Saving…' : service === undefined ? 'Add service' : 'Save'}
        </button>
      </div>
    </form>
  );
}
