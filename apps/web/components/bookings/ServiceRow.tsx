'use client';

import { useState } from 'react';
import { deleteService } from '@/lib/actions/bookings';
import type { Service } from '@/lib/types';
import { ServiceForm } from './ServiceForm';

function formatGmd(cents: number) {
  return `D${(cents / 100).toFixed(2)}`;
}

export function ServiceRow({
  businessId,
  service,
}: {
  businessId: string;
  service: Service;
}) {
  const [editing, setEditing] = useState(false);

  if (editing) {
    return (
      <li className="service-row service-row--editing">
        <ServiceForm
          businessId={businessId}
          service={service}
          onSaved={() => setEditing(false)}
        />
        <button
          type="button"
          className="btn-outline"
          onClick={() => setEditing(false)}
        >
          Cancel
        </button>
      </li>
    );
  }

  return (
    <li className="service-row">
      <div className="service-row__main">
        <span className="service-row__name">{service.name}</span>
        <span className="admin-muted">
          {formatGmd(service.priceCents)} · {service.durationMinutes} min
          {service.active ? '' : ' · hidden from customers'}
        </span>
        {service.description !== null ? (
          <span className="admin-muted service-row__desc">
            {service.description}
          </span>
        ) : null}
      </div>
      <div className="products-table__actions-cell">
        <button
          type="button"
          className="products-table__action"
          onClick={() => setEditing(true)}
        >
          Edit
        </button>
        <form action={deleteService.bind(null, businessId, service.id)}>
          <button type="submit" className="products-table__action">
            Delete
          </button>
        </form>
      </div>
    </li>
  );
}
