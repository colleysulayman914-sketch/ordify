import Link from 'next/link';
import { CheckIcon } from '@/components/icons/CheckIcon';
import { ArrowIcon } from '@/components/marketing/ArrowIcon';
import { Scribble } from '@/components/marketing/Scribble';
import { PRICING_PLANS, planPrice } from '@/lib/pricing';

export function MarketingPricing() {
  return (
    <section id="pricing" className="mk-section" aria-labelledby="pricing-title">
      <div className="mk-wrap">
        <div className="mk-pricing__intro" data-reveal>
          <h2 id="pricing-title" className="mk-h2 mk-h2--center">
            One plan once your <Scribble>trial ends</Scribble>.
          </h2>
          <p>
            Try everything free for 7 days, then subscribe from your dashboard
            when you&apos;re ready. Prices are in Gambian dalasi.
          </p>
        </div>
        <div className="mk-plans">
          {PRICING_PLANS.map((plan, i) => {
            const price = planPrice(plan);
            // Same money style as the rest of the site: "D999", not "999 GMD".
            const amount = price.label.replace(/^([\d,]+) GMD$/, 'D$1');
            const featured = plan.featured === true;
            return (
              <article
                key={plan.tier}
                className={`mk-plan${featured ? ' mk-plan--featured' : ''}`}
                data-reveal
                style={{ transitionDelay: `${i * 110}ms` }}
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
                  className={`${featured ? 'btn-primary' : 'btn-outline'} btn-pill btn-block`}
                >
                  {plan.tier === 'STARTER' ? 'Start free trial' : 'Try it free first'}
                  <ArrowIcon />
                </Link>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
