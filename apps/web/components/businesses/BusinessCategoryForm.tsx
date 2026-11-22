'use client';

import { useActionState } from 'react';
import {
  updateBusinessCategory,
  type UpdateCategoryState,
} from '@/lib/actions/businesses';
import { keepValuesOnSubmit } from '@/lib/forms';
import { BUSINESS_CATEGORY_GROUPS } from '@/lib/business-categories';

const initial: UpdateCategoryState = { error: null, saved: false };

/** Compact category picker for the overview, so existing shops can set one. */
export function BusinessCategoryForm({
  businessId,
  category,
}: {
  businessId: string;
  category: string;
}) {
  const [state, action, pending] = useActionState(
    updateBusinessCategory.bind(null, businessId),
    initial,
  );

  return (
    <form
      onSubmit={keepValuesOnSubmit(action)}
      className="business-category-form"
    >
      <select
        className="input"
        name="category"
        defaultValue={category}
        aria-label="Business category"
      >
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
      <button type="submit" className="btn-outline" disabled={pending}>
        {pending ? 'Saving…' : state.saved ? 'Saved' : 'Save'}
      </button>
      {state.error !== null ? (
        <p role="alert" className="whatsapp-connect__error">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
