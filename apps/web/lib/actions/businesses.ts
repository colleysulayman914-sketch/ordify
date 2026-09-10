'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { apiFetch } from '../api';
import type { Business } from '../types';

export async function createBusiness(formData: FormData) {
  const business = await apiFetch<Business>('/businesses', {
    method: 'POST',
    body: JSON.stringify({
      name: String(formData.get('name')),
      slug: String(formData.get('slug')).toLowerCase().trim(),
    }),
  });
  revalidatePath('/businesses');
  redirect(`/businesses/${business.id}`);
}
