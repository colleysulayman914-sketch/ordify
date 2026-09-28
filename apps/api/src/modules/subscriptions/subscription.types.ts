import type {
  BillingInterval,
  SubscriptionPlanTier,
  SubscriptionStatus,
} from '../../generated/prisma/client';

export const SUBSCRIPTION_CLIENT_REF_PREFIX = 'sub:';

export type SubscriptionSummary = {
  status: SubscriptionStatus;
  planTier: SubscriptionPlanTier;
  billingInterval: BillingInterval | null;
  amountCents: number;
  currency: string;
  trialEndsAt: Date | null;
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  active: boolean;
  onTrial: boolean;
  checkoutRequired: boolean;
};

export type SubscriptionCheckoutSummary = {
  id: string;
  sessionId: string | null;
  launchUrl: string | null;
  status: string;
  chargeState: string;
  expiresAt: Date;
  amountCents: number;
  currency: string;
  billingInterval: BillingInterval;
  confirming: boolean;
};
