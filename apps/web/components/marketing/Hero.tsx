import Link from 'next/link';
import { ArrowIcon } from '@/components/marketing/ArrowIcon';
import { ChatDemo } from '@/components/marketing/ChatDemo';
import { RotatingWords } from '@/components/marketing/RotatingWords';

const WORKS_WITH = [
  'WhatsApp',
  'Wave',
  'Modem Pay',
  'Bank cards',
  'Prices in dalasi',
];

export function Hero() {
  return (
    <section className="mk-hero" aria-labelledby="hero-title">
      <div className="mk-wrap mk-hero__grid">
        <div className="mk-hero__copy">
          <h1 id="hero-title" className="mk-hero__title">
            <span className="mk-hero__line mk-hero__line--accent">
              Your WhatsApp,
            </span>
            <span className="mk-hero__line">
              <RotatingWords
                underline
                words={[
                  'taking orders',
                  'booking haircuts',
                  'haggling fairly',
                  'collecting payments',
                ]}
              />
            </span>
          </h1>
          <p className="mk-hero__lede">
            Ordify answers your shop&apos;s chats, quotes your prices in dalasi,
            haggles within your limits, takes orders and bookings, and sends a
            mobile-money payment link, while you serve the customer in front of
            you.
          </p>
          <div className="mk-hero__actions">
            <Link href="/register" className="btn-primary btn-pill mk-btn-lg">
              Start your 7-day free trial
              <ArrowIcon />
            </Link>
            <Link href="/login" className="mk-textlink">
              Sign in
            </Link>
          </div>
          <p className="mk-hero__note">
            No card needed for the trial. Business is D999 a month after.
          </p>
        </div>

        <div className="mk-hero__visual">
          <div className="mk-hero__stage">
            <ChatDemo />
          </div>
          <div className="mk-float mk-float--paid" aria-hidden="true">
            <span className="mk-float__dot" />
            <span className="mk-float__text">
              <strong>D850 received</strong>
              <small>Paid with Wave</small>
            </span>
          </div>
          <div className="mk-float mk-float--booked" aria-hidden="true">
            <span className="mk-float__dot mk-float__dot--ink" />
            <span className="mk-float__text">
              <strong>Haircut booked</strong>
              <small>Saturday, 10:30</small>
            </span>
          </div>
        </div>
      </div>

      <div className="mk-wrap mk-works">
        <p className="mk-works__label">
          Works with what
          <br />
          your customers use
        </p>
        <div className="mk-works__track">
          <ul className="mk-works__list" aria-label="Works with">
            {[...WORKS_WITH, ...WORKS_WITH].map((item, i) => (
              <li key={`${item}-${i}`} aria-hidden={i >= WORKS_WITH.length}>
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
