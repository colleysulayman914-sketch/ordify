'use client';

import { useActionState } from 'react';
import { ShopTypeFields } from '@/components/businesses/ShopTypeFields';
import { updateShopType, type UpdateShopTypeState } from '@/lib/actions/businesses';
import { keepValuesOnSubmit } from '@/lib/forms';

const initial: UpdateShopTypeState = { error: null, saved: false };

/** Change what kind of shop it is and what it offers, from the overview. */
export function ShopTypeForm({
  businessId,
  category,
  sellsProducts,
  offersServices,
}: {
  businessId: string;
  category: string;
  sellsProducts: boolean;
  offersServices: boolean;
}) {
  const [state, action, pending] = useActionState(
    updateShopType.bind(null, businessId),
    initial,
  );

  return (
    <form onSubmit={keepValuesOnSubmit(action)} className="shop-type-form">
      <ShopTypeFields
        category={category}
        offering={{ sellsProducts, offersServices }}
      />
      {state.error !== null ? (
        <p role="alert" className="whatsapp-connect__error">
          {state.error}
        </p>
      ) : null}
      <button type="submit" className="btn-outline" disabled={pending}>
        {pending ? 'Saving…' : state.saved ? 'Saved' : 'Save'}
      </button>
    </form>
  );
}
