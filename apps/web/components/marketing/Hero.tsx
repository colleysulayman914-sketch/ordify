import Link from 'next/link';
import { ChatDemo } from '@/components/marketing/ChatDemo';

export function Hero() {
  return (
    <section className="mk-hero" aria-labelledby="hero-title">
      <div className="mk-wrap mk-hero__grid">
        <div className="mk-hero__copy">
          <h1 id="hero-title" className="mk-hero__title">
            Your WhatsApp, taking orders while you serve the customer in front of you.
          </h1>
          <p className="mk-hero__lede">
            Ordify answers your shop&apos;s chats, quotes your prices in dalasi,
            haggles within your limits, takes orders and bookings, and sends a
            mobile-money payment link. You run it all from one dashboard.
          </p>
          <div className="mk-hero__actions">
            <Link href="/register" className="btn-primary mk-btn-lg">
              Start your 7-day free trial
            </Link>
            <Link href="/login" className="mk-textlink">
              Sign in
            </Link>
          </div>
          <p className="mk-hero__note">
            No card needed for the trial. Business is D999 a month after.
          </p>
        </div>
        <ChatDemo />
      </div>
    </section>
  );
}
