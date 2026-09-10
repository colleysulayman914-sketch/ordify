'use server';

import { revalidatePath } from 'next/cache';
import { apiFetch } from '../api';
import { requireActiveSubscription } from '../subscription-guard';

export async function createCategory(businessId: string, formData: FormData) {
  await requireActiveSubscription(businessId);
  await apiFetch(`/businesses/${businessId}/categories`, {
    method: 'POST',
    body: JSON.stringify({ name: String(formData.get('name')) }),
  });
  revalidatePath(`/businesses/${businessId}/categories`);
}

export async function deleteCategory(businessId: string, categoryId: string) {
  await requireActiveSubscription(businessId);
  await apiFetch(`/businesses/${businessId}/categories/${categoryId}`, {
    method: 'DELETE',
  });
  revalidatePath(`/businesses/${businessId}/categories`);
}
