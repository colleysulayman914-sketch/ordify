'use server';

import { revalidatePath } from 'next/cache';
import { apiFetch } from '../api';
import { requireActiveSubscription } from '../subscription-guard';

export async function adjustInventory(
  businessId: string,
  productId: string,
  formData: FormData,
) {
  await requireActiveSubscription(businessId);
  await apiFetch(
    `/businesses/${businessId}/products/${productId}/inventory/adjust`,
    {
      method: 'POST',
      body: JSON.stringify({
        delta: Number(formData.get('delta')),
        note: String(formData.get('note') || '') || undefined,
      }),
    },
  );
  revalidatePath(`/businesses/${businessId}/inventory`);
  revalidatePath(`/businesses/${businessId}/products`);
}
