'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ApiError, apiFetch } from '../api';
import type { Business } from '../types';

function shopType(formData: FormData) {
  return {
    category: String(formData.get('category') ?? ''),
    sellsProducts: formData.get('sellsProducts') === 'on',
    offersServices: formData.get('offersServices') === 'on',
  };
}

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
        ...shopType(formData),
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

export type UpdateProfileState = { error: string | null; saved: boolean };

export async function updateShopProfile(
  businessId: string,
  _prev: UpdateProfileState,
  formData: FormData,
): Promise<UpdateProfileState> {
  const text = (name: string) => String(formData.get(name) ?? '');
  let faqs: unknown = [];
  try {
    faqs = JSON.parse(text('faqs') || '[]');
  } catch {
    return { error: 'Could not read the FAQs. Please try again.', saved: false };
  }

  try {
    await apiFetch<Business>(`/businesses/${businessId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        description: text('description'),
        address: text('address'),
        landmark: text('landmark'),
        deliveryInfo: text('deliveryInfo'),
        acceptedPayments: formData.getAll('acceptedPayments').map(String),
        policies: text('policies'),
        languages: formData.getAll('languages').map(String),
        faqs,
      }),
    });
  } catch (error) {
    if (error instanceof ApiError) {
      return {
        error:
          error.status === 403
            ? 'Only the shop owner can change the shop profile.'
            : error.message,
        saved: false,
      };
    }
    throw error;
  }
  revalidatePath(`/businesses/${businessId}`);
  revalidatePath(`/businesses/${businessId}/profile`);
  return { error: null, saved: true };
}

export type UpdateShopTypeState = { error: string | null; saved: boolean };

export async function updateShopType(
  businessId: string,
  _prev: UpdateShopTypeState,
  formData: FormData,
): Promise<UpdateShopTypeState> {
  try {
    await apiFetch<Business>(`/businesses/${businessId}`, {
      method: 'PATCH',
      body: JSON.stringify(shopType(formData)),
    });
  } catch (error) {
    if (error instanceof ApiError) {
      return {
        error:
          error.status === 403
            ? 'Only the shop owner can change what the shop offers.'
            : error.message,
        saved: false,
      };
    }
    throw error;
  }
  // The layout too: the menu depends on what the shop offers.
  revalidatePath(`/businesses/${businessId}`, 'layout');
  revalidatePath('/businesses/all');
  return { error: null, saved: true };
}
