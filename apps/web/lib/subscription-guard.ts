import { redirect } from 'next/navigation';
import { apiFetch } from './api';
import type { SubscriptionSummary } from './types';

export async function requireActiveSubscription(
  businessId: string,
): Promise<SubscriptionSummary> {
  const subscription = await apiFetch<SubscriptionSummary>(
    `/businesses/${businessId}/subscription`,
  );
  if (!subscription.active) {
    redirect(`/businesses/${businessId}/subscription`);
  }
  return subscription;
}
