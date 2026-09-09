'use server';

import { revalidatePath } from 'next/cache';
import { apiFetch } from '../api';
import { requireActiveSubscription } from '../subscription-guard';

export async function createProduct(businessId: string, formData: FormData) {
  await requireActiveSubscription(businessId);
  await apiFetch(`/businesses/${businessId}/products`, {
    method: 'POST',
    body: JSON.stringify({
      name: String(formData.get('name')),
      description: String(formData.get('description') || '') || undefined,
      sku: String(formData.get('sku') || '') || undefined,
      priceCents: Math.round(Number(formData.get('priceGmd')) * 100),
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
