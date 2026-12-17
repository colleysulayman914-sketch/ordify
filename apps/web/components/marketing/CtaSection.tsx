import Link from 'next/link';

export function CtaSection() {
  return (
    <section className="mk-closing" aria-labelledby="closing-title">
      <div className="mk-wrap mk-closing__row">
        <h2 id="closing-title" className="mk-h2">
          Your customers are already on WhatsApp.
        </h2>
        <div className="mk-closing__actions">
          <Link href="/register" className="btn-primary mk-btn-lg">
            Start your 7-day free trial
          </Link>
          <Link href="/login" className="mk-textlink">
            Sign in
          </Link>
        </div>
      </div>
    </section>
  );
}
