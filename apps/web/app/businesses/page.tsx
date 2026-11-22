import { redirect } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import type { Business } from '@/lib/types';

export default async function BusinessesPage() {
  const businesses = await apiFetch<Business[]>('/businesses');

  if (businesses.length === 0) {
    redirect('/businesses/new');
  }

  redirect(`/businesses/${businesses[0].id}`);
}
