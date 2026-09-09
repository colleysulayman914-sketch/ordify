import type { SubscriptionStatus } from '../../generated/prisma/client';

export const SUBSCRIPTION_CLIENT_REF_PREFIX = 'sub:';

export type SubscriptionSummary = {
  status: SubscriptionStatus;
  amountCents: number;
  currency: string;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  active: boolean;
  checkoutRequired: boolean;
};

export type SubscriptionCheckoutSummary = {
  id: string;
  sessionId: string | null;
  launchUrl: string | null;
  status: string;
  expiresAt: Date;
  amountCents: number;
  currency: string;
};
