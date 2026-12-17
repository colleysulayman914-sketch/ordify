import Link from 'next/link';
import { Logo } from '@/components/marketing/Logo';

export function Footer() {
  return (
    <footer className="mk-footer">
      <div className="mk-wrap mk-footer__row">
        <div className="mk-footer__brand">
          <Logo size="footer" />
          <p>Sell and take bookings on WhatsApp. Made for shops in The Gambia.</p>
        </div>
        <nav className="mk-footer__links" aria-label="Footer">
          <Link href="/#what-it-does">What it does</Link>
          <Link href="/#setup">Setup</Link>
          <Link href="/#pricing">Pricing</Link>
          <Link href="/login">Sign in</Link>
          <Link href="/register">Create an account</Link>
          <Link href="/privacy">Privacy</Link>
        </nav>
      </div>
      <p className="mk-wrap mk-footer__legal">© {new Date().getFullYear()} Ordify</p>
    </footer>
  );
}
