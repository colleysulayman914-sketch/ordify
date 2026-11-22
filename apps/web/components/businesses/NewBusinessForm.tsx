'use client';

import { useActionState } from 'react';
import {
  createBusiness,
  type CreateBusinessState,
} from '@/lib/actions/businesses';
import { keepValuesOnSubmit } from '@/lib/forms';
import { BUSINESS_CATEGORY_GROUPS } from '@/lib/business-categories';

const initial: CreateBusinessState = { error: null };

export function NewBusinessForm() {
  const [state, action, pending] = useActionState(createBusiness, initial);

  return (
    <form onSubmit={keepValuesOnSubmit(action)} className="admin-panel">
      <div className="admin-panel__head">
        <h2 className="admin-panel__title">Business details</h2>
      </div>
      <div
        className="admin-panel__body"
        style={{ display: 'grid', gap: '1rem' }}
      >
        <div>
          <label className="label" htmlFor="name">
            Business name
          </label>
          <input className="input" id="name" name="name" required />
        </div>
        <div>
          <label className="label" htmlFor="category">
            What kind of business is it?
          </label>
          <select
            className="input"
            id="category"
            name="category"
            required
            defaultValue=""
          >
            <option value="" disabled>
              Choose a category
            </option>
            {BUSINESS_CATEGORY_GROUPS.map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <p className="admin-muted whatsapp-connect__hint">
            Helps your AI assistant talk to customers the right way.
          </p>
        </div>
        <div>
          <label className="label" htmlFor="slug">
            Slug
          </label>
          <input
            className="input"
            id="slug"
            name="slug"
            pattern="^[a-z0-9]+(?:-[a-z0-9]+)*$"
            placeholder="my-shop"
            required
          />
          <p className="admin-muted whatsapp-connect__hint">
            Lowercase letters, numbers, and hyphens only.
          </p>
        </div>
        <div>
          <label className="label" htmlFor="whatsappPhoneNumber">
            Shop WhatsApp number
          </label>
          <div className="new-business__phone">
            <input
              className="input new-business__country"
              id="whatsappCountryCode"
              name="whatsappCountryCode"
              defaultValue="+220"
              aria-label="Country code"
              inputMode="tel"
              required
            />
            <input
              className="input"
              id="whatsappPhoneNumber"
              name="whatsappPhoneNumber"
              placeholder="7654321"
              inputMode="tel"
              required
            />
          </div>
          <p className="admin-muted whatsapp-connect__hint">
            Customers will message your shop on this number. Use a number that
            isn&apos;t signed in on the WhatsApp app. We&apos;ll text it a code
            next to confirm it&apos;s yours.
          </p>
        </div>
        <div>
          {state.error !== null ? (
            <p role="alert" className="whatsapp-connect__error">
              {state.error}
            </p>
          ) : null}
          <button type="submit" className="btn-primary" disabled={pending}>
            {pending ? 'Creating…' : 'Create business'}
          </button>
        </div>
      </div>
    </form>
  );
}
