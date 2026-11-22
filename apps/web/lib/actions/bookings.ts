'use server';

import { revalidatePath } from 'next/cache';
import { ApiError, apiFetch } from '../api';

export type FormState = { error: string | null; savedAt: number | null };

async function run(
  businessId: string,
  path: string,
  init: RequestInit,
  revalidate: string[],
): Promise<FormState> {
  try {
    await apiFetch(`/businesses/${businessId}${path}`, init);
  } catch (error) {
    if (error instanceof ApiError) return { error: error.message, savedAt: null };
    throw error;
  }
  for (const page of revalidate) revalidatePath(`/businesses/${businessId}${page}`);
  return { error: null, savedAt: Date.now() };
}

function serviceBody(formData: FormData) {
  const text = (key: string) => String(formData.get(key) ?? '').trim();
  return JSON.stringify({
    name: text('name'),
    description: text('description') || null,
    priceCents: Math.round(Number(text('priceGmd')) * 100),
    durationMinutes: Number(text('durationMinutes')),
    active: formData.get('active') === 'on',
  });
}

export async function createService(
  businessId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(
    businessId,
    '/services',
    { method: 'POST', body: serviceBody(formData) },
    ['/services'],
  );
}

export async function updateService(
  businessId: string,
  serviceId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  return run(
    businessId,
    `/services/${serviceId}`,
    { method: 'PATCH', body: serviceBody(formData) },
    ['/services'],
  );
}

export async function deleteService(businessId: string, serviceId: string) {
  await run(businessId, `/services/${serviceId}`, { method: 'DELETE' }, [
    '/services',
  ]);
}

export async function saveBookingSettings(
  businessId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const hours = Array.from({ length: 7 }, (_, weekday) => ({
    weekday,
    open: formData.get(`open-${weekday}`) === 'on',
    opensAt: String(formData.get(`opens-${weekday}`) ?? '') || undefined,
    closesAt: String(formData.get(`closes-${weekday}`) ?? '') || undefined,
  }));
  return run(
    businessId,
    '/booking-settings',
    {
      method: 'PUT',
      body: JSON.stringify({
        capacity: Number(formData.get('capacity') ?? 1),
        hours,
      }),
    },
    ['/bookings'],
  );
}

export async function cancelBooking(businessId: string, bookingId: string) {
  await run(
    businessId,
    `/bookings/${bookingId}/cancel`,
    { method: 'POST' },
    ['/bookings'],
  );
}
