import Link from 'next/link';
import { ArrowIcon } from '@/components/marketing/ArrowIcon';
import { Scribble } from '@/components/marketing/Scribble';

export function CtaSection() {
  return (
    <section className="mk-section mk-section--tight" aria-labelledby="closing-title">
      <div className="mk-wrap">
        <div className="mk-closing" data-reveal>
          <h2 id="closing-title" className="mk-h2 mk-h2--center">
            Your customers are already on <Scribble>WhatsApp</Scribble>.
          </h2>
          <p>
            Set up your shop this afternoon and let Ordify take tonight&apos;s
            chats. Free for 7 days, no card needed.
          </p>
          <div className="mk-closing__actions">
            <Link href="/register" className="btn-primary btn-pill mk-btn-lg">
              Start your 7-day free trial
              <ArrowIcon />
            </Link>
            <Link href="/login" className="mk-textlink mk-textlink--light">
              Sign in
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
