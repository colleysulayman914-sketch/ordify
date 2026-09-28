export const MODEM_NETWORKS = ['wave', 'afrimoney', 'qmoney', 'aps'] as const;

/** Gambian mobile-money wallets are 9 digits, with no country code. */
export const MODEM_ACCOUNT_NUMBER = /^\d{9}$/;

/** Keep the 9-digit national number. Drops a pasted trunk 0 or 220 prefix. */
export function normalizeModemAccountNumber(value: string): string {
  let digits = value.replace(/\D/g, '');
  if (digits.startsWith('220') && digits.length > 9) {
    digits = digits.slice(3);
  }
  if (digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return digits.slice(0, 9);
}

export type ModemNetwork = (typeof MODEM_NETWORKS)[number];

export type ModemChargeInput = {
  amountDalasis: number;
  currency: string;
  network: ModemNetwork;
  accountNumber: string;
  clientReference: string;
};

export type ModemChargeResult = {
  paymentIntentId: string;
  expiresAt: string | null;
};

export type ModemWebhookEvent = {
  event: string;
  payload?: {
    id?: string;
    amount?: number | string;
    currency?: string;
    metadata?: Record<string, unknown> | null;
    payment_intent_id?: string | null;
    status?: string;
  };
};

export type PaymentLinkSummary = {
  id: string;
  sessionId: string | null;
  launchUrl: string | null;
  status: string;
  expiresAt: Date;
  amountCents: number;
  currency: string;
};

export type PublicCheckoutView = {
  id: string;
  amountCents: number;
  amountDalasis: number;
  currency: string;
  status: string;
  chargeState: string;
  expiresAt: Date;
  confirming: boolean;
};

export function clientReferenceFromMetadata(
  metadata: Record<string, unknown> | null | undefined,
): string | undefined {
  const value = metadata?.client_reference;
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}
