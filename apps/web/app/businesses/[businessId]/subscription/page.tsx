import { PageHeader } from '@/components/dashboard/PageHeader';
import { startSubscriptionCheckout } from '@/lib/actions/subscription';
import { apiFetch } from '@/lib/api';
import { PRICING_PLANS, planPrice, type PricingPlan } from '@/lib/pricing';
import type { BillingInterval, SubscriptionSummary } from '@/lib/types';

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

function formatAmount(cents: number, currency: string, onTrial: boolean) {
  if (onTrial || cents === 0) return 'Free';
  return `${(cents / 100).toLocaleString('en-US', { maximumFractionDigits: 0 })} ${currency}`;
}

function formatInterval(interval: BillingInterval | null) {
  if (interval === 'ANNUAL') return 'Annual';
  if (interval === 'MONTHLY') return 'Monthly';
  return '—';
}

function trialDaysLeft(trialEndsAt: string | null): number | null {
  if (trialEndsAt === null) return null;
  const ms = new Date(trialEndsAt).getTime() - Date.now();
  if (ms <= 0) return 0;
  return Math.ceil(ms / (24 * 60 * 60 * 1000));
}

function isPaidBusiness(subscription: SubscriptionSummary) {
  return (
    subscription.active &&
    !subscription.onTrial &&
    subscription.planTier === 'BUSINESS'
  );
}

function planStatusLabel(plan: PricingPlan, subscription: SubscriptionSummary) {
  const paidBusiness = isPaidBusiness(subscription);
  if (plan.tier === 'STARTER') {
    if (subscription.onTrial) {
      const daysLeft = trialDaysLeft(subscription.trialEndsAt);
      if (daysLeft === null) return 'Current trial';
      return `Current trial · ${daysLeft} day${daysLeft === 1 ? '' : 's'} left`;
    }
    if (paidBusiness) return 'Upgraded to Business';
    return 'Starter trial ended';
  }
  if (paidBusiness) return 'Current plan';
  return '—';
}

function billingLabel(plan: PricingPlan) {
  if (plan.tier === 'STARTER') return '7-day trial';
  return 'Monthly';
}

export default async function SubscriptionPage({ params }: PageProps) {
  const { businessId } = await params;
  const subscription = await apiFetch<SubscriptionSummary>(
    `/businesses/${businessId}/subscription`,
  );

  const checkout = startSubscriptionCheckout.bind(null, businessId);
  const paidBusiness = isPaidBusiness(subscription);

  const planLabel = subscription.onTrial
    ? 'Starter trial'
    : subscription.planTier === 'BUSINESS' && subscription.active
      ? 'Business'
      : subscription.status;

  const activityLabel = subscription.onTrial
    ? 'Trial'
    : subscription.active
      ? 'Active'
      : 'Inactive';

  return (
    <div>
      <PageHeader
        title="Subscription"
        crumbs={[
          { label: 'Dashboard', href: `/businesses/${businessId}` },
          { label: 'Subscription' },
        ]}
      />

      <div className="admin-main">
        <section className="admin-panel">
          <div className="admin-panel__head">
            <h2 className="admin-panel__title">Current status</h2>
          </div>
          <div className="table-scroll">
            <table className="products-table">
              <thead>
                <tr>
                  <th>Plan</th>
                  <th>Status</th>
                  <th>Amount</th>
                  <th>Interval</th>
                  <th>Trial ends</th>
                  <th>Period start</th>
                  <th>Period end</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="products-table__name">{planLabel}</td>
                  <td>
                    <span
                      className={`products-status ${
                        subscription.active
                          ? 'products-status--approved'
                          : 'products-status--draft'
                      }`}
                    >
                      {activityLabel}
                    </span>
                  </td>
                  <td>
                    {formatAmount(
                      subscription.amountCents,
                      subscription.currency,
                      subscription.onTrial,
                    )}
                  </td>
                  <td>{formatInterval(subscription.billingInterval)}</td>
                  <td>{formatDate(subscription.trialEndsAt)}</td>
                  <td>{formatDate(subscription.currentPeriodStart)}</td>
                  <td>{formatDate(subscription.currentPeriodEnd)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="admin-panel">
          <div className="admin-panel__head">
            <h2 className="admin-panel__title">Plans</h2>
          </div>
          <div className="table-scroll">
            <table className="products-table">
              <thead>
                <tr>
                  <th>Plan</th>
                  <th>Price</th>
                  <th>Billing</th>
                  <th>Includes</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {PRICING_PLANS.map((plan) => {
                  const price = planPrice(plan);
                  const showCheckout = plan.tier === 'BUSINESS' && !paidBusiness;
                  return (
                    <tr key={plan.tier}>
                      <td className="products-table__name">{plan.name}</td>
                      <td>
                        {price.label}{' '}
                        <span className="admin-muted">{price.period}</span>
                      </td>
                      <td>{billingLabel(plan)}</td>
                      <td>
                        <ul className="subscription-includes">
                          {plan.features.map((feature) => (
                            <li key={feature}>{feature}</li>
                          ))}
                        </ul>
                      </td>
                      <td>{planStatusLabel(plan, subscription)}</td>
                      <td>
                        {showCheckout ? (
                          <form action={checkout}>
                            <input type="hidden" name="interval" value="MONTHLY" />
                            <button type="submit" className="btn-primary">
                              Subscribe
                            </button>
                          </form>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="admin-muted subscription-note">
            Wave Checkout opens in a new window. Use mock mode locally with{' '}
            <code>WAVE_API_KEY=test-mock-token</code>.
          </p>
        </section>
      </div>
    </div>
  );
}
