'use client';

import { useActionState, useEffect, useState } from 'react';
import {
  createBusiness,
  type CreateBusinessState,
} from '@/lib/actions/businesses';
import { ShopTypeFields } from '@/components/businesses/ShopTypeFields';
import { keepValuesOnSubmit } from '@/lib/forms';
import {
  clearPendingBusinessName,
  readPendingBusinessName,
  slugify,
} from '@/lib/pending-business';

const initial: CreateBusinessState = { error: null };

export function NewBusinessForm() {
  const [state, action, pending] = useActionState(createBusiness, initial);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  // Follow the name until the owner edits the link name themselves.
  const [slugEdited, setSlugEdited] = useState(false);

  useEffect(() => {
    const fromSignup = readPendingBusinessName();
    if (fromSignup.length > 0) {
      setName(fromSignup);
      setSlug(slugify(fromSignup));
    }
  }, []);

  const submit = keepValuesOnSubmit(action);

  return (
    <form
      onSubmit={(event) => {
        clearPendingBusinessName();
        submit(event);
      }}
      className="admin-panel"
    >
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
          <input
            className="input"
            id="name"
            name="name"
            required
            minLength={2}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (!slugEdited) setSlug(slugify(event.target.value));
            }}
          />
        </div>
        <ShopTypeFields />
        <div>
          <label className="label" htmlFor="slug">
            Short link name
          </label>
          <input
            className="input"
            id="slug"
            name="slug"
            pattern="^[a-z0-9]+(?:-[a-z0-9]+)*$"
            placeholder="my-shop"
            required
            value={slug}
            onChange={(event) => {
              setSlugEdited(true);
              setSlug(event.target.value.toLowerCase());
            }}
          />
          <p className="admin-muted whatsapp-connect__hint">
            Filled in from the business name. Lowercase letters, numbers and
            hyphens only.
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
