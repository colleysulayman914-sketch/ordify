import { redirect } from 'next/navigation';
import { ApiError, apiFetch } from './api';
import type { SubscriptionSummary } from './types';

export async function requireActiveSubscription(
  businessId: string,
): Promise<SubscriptionSummary> {
  let subscription: SubscriptionSummary;
  try {
    subscription = await apiFetch<SubscriptionSummary>(
      `/businesses/${businessId}/subscription`,
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      redirect(`/businesses/${businessId}/subscription`);
    }
    throw error;
  }

  if (!subscription.active) {
    redirect(`/businesses/${businessId}/subscription`);
  }
  return subscription;
}
