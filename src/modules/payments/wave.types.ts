export interface WaveCheckoutSession {
  id: string;
  amount: string;
  currency: string;
  checkout_status: 'open' | 'complete' | 'expired';
  payment_status?:
    'pending' | 'succeeded' | 'cancelled' | 'processing' | string;
  client_reference?: string | null;
  wave_launch_url: string;
  when_expires?: string | null;
  when_completed?: string | null;
}

export interface CreateWaveSessionInput {
  amount: string;
  currency: string;
  clientReference: string;
  successUrl?: string;
  errorUrl?: string;
  restrictPayerMobile?: string;
}

export interface WaveWebhookPayload {
  id: string;
  type: string;
  data: {
    id: string;
    amount?: string;
    currency?: string;
    checkout_status?: string;
    payment_status?: string;
    client_reference?: string | null;
    wave_launch_url?: string;
    when_expires?: string | null;
  };
}

export type PaymentLinkSummary = {
  id: string;
  sessionId: string | null;
  launchUrl: string | null;
  status: string;
  expiresAt: Date;
  amountCents: number;
  currency: string;
};
