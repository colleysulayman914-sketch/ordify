import Link from 'next/link';
import { CheckIcon } from '@/components/icons/CheckIcon';
import type { BillingInterval, PricingPlan } from '@/lib/pricing';
import { planPrice } from '@/lib/pricing';

type PricingPlanCardProps = {
  plan: PricingPlan;
  href?: string;
  formAction?: (formData: FormData) => void | Promise<void>;
  checkoutInterval?: BillingInterval;
  statusLabel?: string;
};

function CardContent({
  plan,
  statusLabel,
}: {
  plan: PricingPlan;
  statusLabel?: string;
}) {
  const { label: displayPrice, period: displayPeriod } = planPrice(plan);

  return (
    <>
      <div className="pricing-plan-card__header">
        <span className="badge badge--compact">{plan.badge}</span>
        <h3 className="pricing-plan-card__name">{plan.name}</h3>
        <p className="pricing-plan-card__price">
          {displayPrice}
          <span className="pricing-plan-card__period"> {displayPeriod}</span>
        </p>
        <p className="pricing-plan-card__tagline">{plan.tagline}</p>
        <div className="pricing-plan-card__status-wrap">
          {statusLabel !== undefined && (
            <p className="pricing-plan-card__status">{statusLabel}</p>
          )}
        </div>
      </div>
      <ul className="pricing-plan-card__features">
        {plan.features.map((feature) => (
          <li key={feature} className="pricing-plan-card__feature">
            <CheckIcon className="pricing-plan-card__check" />
            <span>{feature}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

export function PricingPlanCard({
  plan,
  href,
  formAction,
  checkoutInterval,
  statusLabel,
}: PricingPlanCardProps) {
  const cardClass = [
    'pricing-plan-card',
    plan.featured ? 'pricing-plan-card--featured' : '',
    href !== undefined || formAction !== undefined
      ? 'pricing-plan-card--clickable'
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  if (href !== undefined) {
    return (
      <Link href={href} className={cardClass}>
        <CardContent plan={plan} />
      </Link>
    );
  }

  if (formAction !== undefined && checkoutInterval !== undefined) {
    return (
      <form action={formAction} className={cardClass}>
        <input type="hidden" name="interval" value={checkoutInterval} />
        <button type="submit" className="pricing-plan-card__surface">
          <CardContent plan={plan} />
        </button>
      </form>
    );
  }

  return (
    <article className={cardClass}>
      <CardContent plan={plan} statusLabel={statusLabel} />
    </article>
  );
}
