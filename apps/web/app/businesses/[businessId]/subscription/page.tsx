import { PricingPlans } from '@/components/marketing/PricingPlans';
import { startSubscriptionCheckout } from '@/lib/actions/subscription';
import { apiFetch } from '@/lib/api';
import type { SubscriptionSummary } from '@/lib/types';

type PageProps = {
  params: Promise<{ businessId: string }>;
};

function formatDate(iso: string | null) {
  if (iso === null) return '—';
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export default async function SubscriptionPage({ params }: PageProps) {
  const { businessId } = await params;
  const subscription = await apiFetch<SubscriptionSummary>(
    `/businesses/${businessId}/subscription`,
  );

  const checkout = startSubscriptionCheckout.bind(null, businessId);

  const statusLabel = subscription.onTrial
    ? 'Starter trial'
    : subscription.planTier === 'BUSINESS' && subscription.active
      ? 'Business (active)'
      : subscription.status;

  const renewalLabel = subscription.onTrial
    ? `Trial ends ${formatDate(subscription.trialEndsAt)}`
    : subscription.active && subscription.currentPeriodEnd !== null
      ? `Renews ${formatDate(subscription.currentPeriodEnd)}`
      : 'Subscribe to unlock commerce features';

  return (
    <div className="subscription-page">
      <h1 className="page-title">Platform subscription</h1>
      <p className="page-subtitle">
        Choose a plan for your business. Start with a free 7-day trial, then
        subscribe to Business via Wave.
      </p>

      <div className="subscription-status-strip">
        <div>
          <p className="subscription-status-strip__label">Current plan</p>
          <p className="subscription-status-strip__value">{statusLabel}</p>
        </div>
        <div>
          <p className="subscription-status-strip__label">
            {subscription.onTrial ? 'Trial ends' : 'Billing'}
          </p>
          <p className="subscription-status-strip__value">{renewalLabel}</p>
        </div>
        {subscription.planTier === 'BUSINESS' &&
          subscription.billingInterval !== null && (
            <div>
              <p className="subscription-status-strip__label">Interval</p>
              <p className="subscription-status-strip__value">
                {subscription.billingInterval === 'ANNUAL' ? 'Annual' : 'Monthly'}
              </p>
            </div>
          )}
      </div>

      <PricingPlans
        mode="dashboard"
        subscription={subscription}
        checkoutAction={checkout}
      />

      <p className="mt-6 text-xs text-[var(--text-muted)]">
        Wave Checkout opens in a new window. Use mock mode locally with{' '}
        <code>WAVE_API_KEY=test-mock-token</code>.
      </p>
    </div>
  );
}
