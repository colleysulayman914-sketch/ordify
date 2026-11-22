'use server';

import { ApiError, apiFetch } from '../api';
import type { BillingInterval, SubscriptionSummary } from '../types';

export type SubscriptionCheckoutResult = {
  id: string;
  status: string;
  chargeState: string;
  amountCents: number;
  currency: string;
  expiresAt: string;
  confirming: boolean;
};

export async function startSubscriptionCheckout(
  businessId: string,
  input: { interval: BillingInterval; network: string; accountNumber: string },
): Promise<
  { ok: true; checkout: SubscriptionCheckoutResult } | { ok: false; message: string }
> {
  try {
    const checkout = await apiFetch<SubscriptionCheckoutResult>(
      `/businesses/${businessId}/subscription/checkout`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    );
    return { ok: true, checkout };
  } catch (error) {
    if (error instanceof ApiError) {
      return { ok: false, message: error.message };
    }
    throw error;
  }
}

export async function getSubscriptionStatus(
  businessId: string,
): Promise<SubscriptionSummary> {
  return apiFetch<SubscriptionSummary>(
    `/businesses/${businessId}/subscription`,
  );
}
