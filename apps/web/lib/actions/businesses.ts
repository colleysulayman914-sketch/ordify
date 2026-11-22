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
