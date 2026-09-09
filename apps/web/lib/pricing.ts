export type BillingInterval = 'MONTHLY' | 'ANNUAL';

export type PlanTier = 'STARTER' | 'BUSINESS';

export type PricingPlan = {
  tier: PlanTier;
  name: string;
  badge: string;
  tagline: string;
  featured?: boolean;
  billingInterval: BillingInterval | null;
  features: string[];
};

export const MONTHLY_PRICE_CENTS = 99900;
export const CURRENCY = 'GMD';

export const PRICING_PLANS: PricingPlan[] = [
  {
    tier: 'STARTER',
    name: 'Starter',
    badge: 'Free trial',
    tagline: 'Try Ordify free for 7 days',
    billingInterval: null,
    features: [
      'Products, categories & inventory',
      'WhatsApp AI shopping assistant',
      'Wave checkout for customer orders',
      'Full dashboard access during trial',
    ],
  },
  {
    tier: 'BUSINESS',
    name: 'Business',
    badge: 'Most popular',
    tagline: 'Everything you need to sell on WhatsApp',
    featured: true,
    billingInterval: 'MONTHLY',
    features: [
      'Unlimited products & categories',
      'WhatsApp AI assistant for customers',
      'Wave payments with webhook sync',
      'Inventory tracking & low-stock alerts',
      'Priority email support',
    ],
  },
];

export function formatPrice(cents: number): string {
  return `${(cents / 100).toLocaleString('en-US', { maximumFractionDigits: 0 })} ${CURRENCY}`;
}

export function planPrice(plan: PricingPlan): {
  label: string;
  period: string;
} {
  if (plan.tier === 'STARTER') {
    return { label: 'Free', period: '7-day trial' };
  }
  return {
    label: formatPrice(MONTHLY_PRICE_CENTS),
    period: '/ month',
  };
}
