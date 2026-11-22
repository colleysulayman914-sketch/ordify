import { CheckIcon } from '@/components/icons/CheckIcon';
import { Button } from '@/components/ui/Button';

const benefits = [
  'Products, categories & inventory',
  'WhatsApp AI shopping assistant',
  'Ordify checkout for customer orders',
  'No free trial — pay to activate',
];

export function PricingCard() {
  return (
    <article className="pricing-card mx-auto max-w-md rounded-2xl bg-white text-center">
      <span className="badge badge--compact">Platform</span>
      <h3 className="pricing-card__heading">Business subscription</h3>
      <p className="pricing-card__price">
        999 <span className="pricing-card__period">GMD / month</span>
      </p>
      <ul className="pricing-card__benefits">
        {benefits.map((b) => (
          <li key={b} className="pricing-card__benefit">
            <CheckIcon className="pricing-card__check" />
            <span>{b}</span>
          </li>
        ))}
      </ul>
      <Button href="/register" className="btn-block pricing-card__cta">
        Create account
      </Button>
    </article>
  );
}
