'use client';

import type { SubscriptionSummary } from '@/lib/types';
import { PRICING_PLANS } from '@/lib/pricing';
import { PricingPlanCard } from './PricingPlanCard';

type PricingPlansProps = {
  mode: 'marketing' | 'dashboard';
  subscription?: SubscriptionSummary | null;
  checkoutAction?: (formData: FormData) => void | Promise<void>;
};

function trialDaysLeft(trialEndsAt: string | null): number | null {
  if (trialEndsAt === null) return null;
  const ms = new Date(trialEndsAt).getTime() - Date.now();
  if (ms <= 0) return 0;
  return Math.ceil(ms / (24 * 60 * 60 * 1000));
}

function isPaidBusiness(
  subscription: SubscriptionSummary | null | undefined,
): boolean {
  return (
    subscription?.active === true &&
    subscription.onTrial !== true &&
    subscription.planTier === 'BUSINESS'
  );
}

export function PricingPlans({
  mode,
  subscription,
  checkoutAction,
}: PricingPlansProps) {
  const onTrial = subscription?.onTrial === true;
  const paidBusiness = isPaidBusiness(subscription);
  const daysLeft = trialDaysLeft(subscription?.trialEndsAt ?? null);

  return (
    <div className="pricing-plans">
      <div className="pricing-plans-grid">
        {PRICING_PLANS.map((plan) => {
          if (mode === 'marketing') {
            return (
              <PricingPlanCard key={plan.tier} plan={plan} href="/register" />
            );
          }

          if (plan.tier === 'STARTER') {
            let statusLabel = 'Starter trial ended';
            if (onTrial) {
              statusLabel =
                daysLeft !== null
                  ? `Current trial · ${daysLeft} day${daysLeft === 1 ? '' : 's'} left`
                  : 'Current trial';
            } else if (paidBusiness) {
              statusLabel = 'Upgraded to Business';
            }
            return (
              <PricingPlanCard key={plan.tier} plan={plan} statusLabel={statusLabel} />
            );
          }

          if (paidBusiness) {
            return (
              <PricingPlanCard key={plan.tier} plan={plan} statusLabel="Current plan" />
            );
          }
          return (
            <PricingPlanCard
              key={plan.tier}
              plan={plan}
              formAction={checkoutAction}
              checkoutInterval="MONTHLY"
            />
          );
        })}
      </div>
    </div>
  );
}
