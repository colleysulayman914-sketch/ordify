'use server';

import { redirect } from 'next/navigation';
import { apiFetch } from '../api';
import type { BillingInterval } from '../types';

export async function startSubscriptionCheckout(
  businessId: string,
  formData: FormData,
) {
  const raw = formData.get('interval');
  const interval: BillingInterval =
    raw === 'ANNUAL' ? 'ANNUAL' : 'MONTHLY';

  const checkout = await apiFetch<{ launchUrl: string | null }>(
    `/businesses/${businessId}/subscription/checkout`,
    {
      method: 'POST',
      body: JSON.stringify({ interval }),
    },
  );
  if (checkout.launchUrl) redirect(checkout.launchUrl);
  throw new Error('Checkout session did not return a payment link.');
}
