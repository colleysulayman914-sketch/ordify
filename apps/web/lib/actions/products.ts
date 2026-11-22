'use server';

import { revalidatePath } from 'next/cache';
import { ApiError, apiFetch } from '../api';
import { requireActiveSubscription } from '../subscription-guard';

export type UpdateProductState = { error: string | null; saved: boolean };

export async function updateProduct(
  businessId: string,
  productId: string,
  _prev: UpdateProductState,
  formData: FormData,
): Promise<UpdateProductState> {
  await requireActiveSubscription(businessId);
  const text = (key: string) => String(formData.get(key) ?? '').trim();
  try {
    await apiFetch(`/businesses/${businessId}/products/${productId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        name: text('name'),
        description: text('description') || null,
        sku: text('sku') || null,
        priceCents: Math.round(Number(formData.get('priceGmd')) * 100),
        minPriceCents: gmdToCentsOrNull(formData.get('minPriceGmd')),
        categoryId: text('categoryId') || null,
        active: formData.get('active') === 'on',
        minStock: Number(formData.get('minStock') || 0),
      }),
    });
  } catch (error) {
    if (error instanceof ApiError) return { error: error.message, saved: false };
    throw error;
  }
  revalidatePath(`/businesses/${businessId}/products`);
  return { error: null, saved: true };
}

export async function createProduct(businessId: string, formData: FormData) {
  await requireActiveSubscription(businessId);
  await apiFetch(`/businesses/${businessId}/products`, {
    method: 'POST',
    body: JSON.stringify({
      name: String(formData.get('name')),
      description: String(formData.get('description') || '') || undefined,
      sku: String(formData.get('sku') || '') || undefined,
      priceCents: Math.round(Number(formData.get('priceGmd')) * 100),
      minPriceCents: gmdToCentsOrNull(formData.get('minPriceGmd')),
      currency: 'GMD',
      categoryId: String(formData.get('categoryId') || '') || undefined,
      initialAvailable: Number(formData.get('initialAvailable') || 0),
      minStock: Number(formData.get('minStock') || 0),
    }),
  });
  revalidatePath(`/businesses/${businessId}/products`);
}

export async function deleteProduct(businessId: string, productId: string) {
  await requireActiveSubscription(businessId);
  await apiFetch(`/businesses/${businessId}/products/${productId}`, {
    method: 'DELETE',
  });
  revalidatePath(`/businesses/${businessId}/products`);
}

/** Optional dalasi amount from a form field, in bututs; empty means none. */
function gmdToCentsOrNull(value: FormDataEntryValue | null): number | null {
  const text = String(value ?? '').trim();
  if (text.length === 0) return null;
  const amount = Number(text);
  return Number.isFinite(amount) ? Math.round(amount * 100) : null;
}
