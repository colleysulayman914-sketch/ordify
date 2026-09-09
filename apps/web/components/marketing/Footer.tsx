import Link from 'next/link';
import { Logo } from '@/components/marketing/Logo';

export function Footer() {
  return (
    <footer className="site-footer border-t border-[var(--border)] bg-white">
      <div className="container-marketing grid gap-10 md:grid-cols-3">
        <div>
          <Logo size="footer" />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-[var(--text-muted)]">
            AI-powered WhatsApp commerce for growing businesses.
          </p>
        </div>
        <div>
          <p className="font-semibold text-[var(--text-dark)]">Product</p>
          <ul className="mt-4 space-y-2 text-sm text-[var(--text-muted)]">
            <li><a href="#features">Features</a></li>
            <li><a href="#how-it-works">How it works</a></li>
            <li><a href="#pricing">Pricing</a></li>
          </ul>
        </div>
        <div>
          <p className="font-semibold text-[var(--text-dark)]">Account</p>
          <ul className="mt-4 space-y-2 text-sm text-[var(--text-muted)]">
            <li><Link href="/login">Sign in</Link></li>
            <li><Link href="/register">Register</Link></li>
          </ul>
        </div>
      </div>
      <p className="container-marketing mt-10 border-t border-[var(--border)] pt-8 text-center text-xs text-[var(--text-muted)]">
        © {new Date().getFullYear()} Ordify.
      </p>
    </footer>
  );
}
