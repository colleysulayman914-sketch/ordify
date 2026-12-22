export const MODEM_NETWORKS = ['wave', 'afrimoney', 'qmoney', 'aps'] as const;

/** Gambian numbers are 7 digits; Modem Pay also takes 9. No country code. */
export const MODEM_ACCOUNT_NUMBER = /^(\d{7}|\d{9})$/;

/** Keep the national number. Drops a pasted trunk 0 or 220 prefix. */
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
  /** Where Modem Pay sends the customer afterwards (our /pay page). */
  returnUrl?: string;
  /** This payment's events go here, signed with our secret key. */
  callbackUrl?: string;
};

export type ModemChargeResult = {
  paymentIntentId: string;
  expiresAt: string | null;
  /** Modem Pay says to always send the customer here, whatever the network. */
  paymentLink: string | null;
  /** Lets us ask Modem Pay for the result (verify). */
  intentSecret: string | null;
};

/** What Modem Pay says about a sent charge, when we ask. */
export type ModemIntentResult = {
  /** requires_payment_method, processing, successful, failed, cancelled, expired */
  status: string;
  amount: number | string | undefined;
  currency: string | undefined;
  transactionId: string | undefined;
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
  /** Where the customer finishes paying once the charge is sent. */
  checkoutUrl: string | null;
  /** Shown on the page; only filled by the checkout lookup. */
  businessName?: string;
  /** What is being paid for, e.g. "Wash and blow-dry, Thu 24 Dec at 16:00". */
  purpose?: string;
};

export function clientReferenceFromMetadata(
  metadata: Record<string, unknown> | null | undefined,
): string | undefined {
  const value = metadata?.client_reference;
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}
