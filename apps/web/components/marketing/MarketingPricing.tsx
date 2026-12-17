import Link from 'next/link';
import { CheckIcon } from '@/components/icons/CheckIcon';
import { PRICING_PLANS, planPrice } from '@/lib/pricing';

export function MarketingPricing() {
  return (
    <section id="pricing" className="mk-section" aria-labelledby="pricing-title">
      <div className="mk-wrap">
        <div className="mk-pricing__intro">
          <h2 id="pricing-title" className="mk-h2">
            One plan once your trial ends.
          </h2>
          <p>
            Try everything free for 7 days, then subscribe from your dashboard
            when you&apos;re ready. Prices are in Gambian dalasi.
          </p>
        </div>
        <div className="mk-plans">
          {PRICING_PLANS.map((plan) => {
            const price = planPrice(plan);
            // Same money style as the rest of the site: "D999", not "999 GMD".
            const amount = price.label.replace(/^([\d,]+) GMD$/, 'D$1');
            return (
              <article
                key={plan.tier}
                className={`mk-plan${plan.featured === true ? ' mk-plan--featured' : ''}`}
              >
                <h3 className="mk-plan__name">{plan.name}</h3>
                <p className="mk-plan__price">
                  <span className="mk-plan__amount">{amount}</span>
                  <span className="mk-plan__period">{price.period}</span>
                </p>
                <p className="mk-plan__tagline">{plan.tagline}</p>
                <ul className="mk-plan__features">
                  {plan.features.map((feature) => (
                    <li key={feature}>
                      <CheckIcon className="mk-plan__check" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <Link
                  href="/register"
                  className={`${plan.featured === true ? 'btn-primary' : 'btn-outline'} btn-block`}
                >
                  {plan.tier === 'STARTER' ? 'Start free trial' : 'Try it free first'}
                </Link>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
