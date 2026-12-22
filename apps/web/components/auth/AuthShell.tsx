import Link from 'next/link';
import type { ReactNode } from 'react';
import { Scribble } from '@/components/marketing/Scribble';

/**
 * Sign in / sign up: the form on the left, and on wide screens a dark panel
 * on the right in the same style as the landing page.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="auth-page">
      <div className="auth-page__inner">
        {children}
        <p className="auth-page__back">
          <Link href="/">← Back to home</Link>
        </p>
      </div>

      <aside className="auth-aside" aria-hidden="true">
        <p className="auth-aside__title">
          Your shop, open on <Scribble now>WhatsApp</Scribble> all day.
        </p>
        <p className="auth-aside__text">
          Ordify answers chats, takes orders and bookings, and collects
          payments in dalasi while you serve the customer in front of you.
        </p>
        <div className="auth-aside__cards">
          <div className="mk-float auth-aside__card">
            <span className="mk-float__dot" />
            <span className="mk-float__text">
              <strong>New order · D850</strong>
              <small>Blue ankara dress, Kololi</small>
            </span>
          </div>
          <div className="mk-float auth-aside__card">
            <span className="mk-float__dot mk-float__dot--ink" />
            <span className="mk-float__text">
              <strong>Haircut booked</strong>
              <small>Saturday, 10:30</small>
            </span>
          </div>
        </div>
      </aside>
    </div>
  );
}
