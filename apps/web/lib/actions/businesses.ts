'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ApiError, apiFetch } from '../api';
import type { Business } from '../types';

export type CreateBusinessState = { error: string | null };

export async function createBusiness(
  _prev: CreateBusinessState,
  formData: FormData,
): Promise<CreateBusinessState> {
  let business: Business;
  try {
    business = await apiFetch<Business>('/businesses', {
      method: 'POST',
      body: JSON.stringify({
        name: String(formData.get('name')),
        slug: String(formData.get('slug')).toLowerCase().trim(),
        category: String(formData.get('category') ?? ''),
        whatsappCountryCode: String(formData.get('whatsappCountryCode') ?? ''),
        whatsappPhoneNumber: String(formData.get('whatsappPhoneNumber') ?? ''),
      }),
    });
  } catch (error) {
    if (error instanceof ApiError) return { error: error.message };
    throw error;
  }
  revalidatePath('/businesses');
  // Next step of signup: verify the shop's WhatsApp number.
  redirect(`/businesses/${business.id}/whatsapp`);
}

export type UpdateCategoryState = { error: string | null; saved: boolean };

export async function updateBusinessCategory(
  businessId: string,
  _prev: UpdateCategoryState,
  formData: FormData,
): Promise<UpdateCategoryState> {
  try {
    await apiFetch<Business>(`/businesses/${businessId}`, {
      method: 'PATCH',
      body: JSON.stringify({ category: String(formData.get('category') ?? '') }),
    });
  } catch (error) {
    if (error instanceof ApiError) {
      return {
        error:
          error.status === 403
            ? 'Only the shop owner can change the category.'
            : error.message,
        saved: false,
      };
    }
    throw error;
  }
  revalidatePath(`/businesses/${businessId}`);
  revalidatePath('/businesses/all');
  return { error: null, saved: true };
}
