'use server';

import { getApiBase } from '../constants';

export type PublicCheckout = {
  id: string;
  amountDalasis: number;
  currency: string;
  status: string;
  chargeState: string;
  expiresAt: string;
  confirming: boolean;
  /** Modem Pay's page where the customer finishes paying (Wave, APS, ...). */
  checkoutUrl: string | null;
  businessName?: string;
  purpose?: string;
};

export type ChargeResult =
  | { ok: true; checkout: PublicCheckout }
  | { ok: false; message: string };

async function readCheckout(paymentId: string, init?: RequestInit): Promise<ChargeResult> {
  const response = await fetch(
    `${getApiBase()}/payments/${paymentId}${init?.method === 'POST' ? '/charge' : '/checkout'}`,
    {
      ...init,
      cache: 'no-store',
      headers: {
        ...(init?.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
    },
  );
  const text = await response.text();
  const body = text.length > 0 ? (JSON.parse(text) as PublicCheckout & { message?: string | string[] }) : undefined;
  if (!response.ok) {
    const message = Array.isArray(body?.message)
      ? body.message.join(', ')
      : body?.message ?? `Request failed (${response.status})`;
    return { ok: false, message };
  }
  return { ok: true, checkout: body as PublicCheckout };
}

export async function loadPublicCheckout(paymentId: string): Promise<ChargeResult> {
  return readCheckout(paymentId);
}

export async function submitPublicCharge(
  paymentId: string,
  input: { network: string; accountNumber: string },
): Promise<ChargeResult> {
  return readCheckout(paymentId, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
