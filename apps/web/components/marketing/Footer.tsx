import Link from 'next/link';
import { Logo } from '@/components/marketing/Logo';

const columns = [
  {
    title: 'Product',
    links: [
      { href: '/#what-it-does', label: 'What it does' },
      { href: '/#setup', label: 'Setup' },
      { href: '/#pricing', label: 'Pricing' },
    ],
  },
  {
    title: 'Account',
    links: [
      { href: '/login', label: 'Sign in' },
      { href: '/register', label: 'Create an account' },
    ],
  },
  {
    title: 'Legal',
    links: [{ href: '/privacy', label: 'Privacy policy' }],
  },
];

export function Footer() {
  return (
    <footer className="mk-footer">
      <div className="mk-wrap mk-footer__row">
        <div className="mk-footer__brand">
          <Logo size="footer" />
          <p>Sell and take bookings on WhatsApp. Made for shops in The Gambia.</p>
          <p className="mk-footer__legal">
            © {new Date().getFullYear()} Ordify. All rights reserved.
          </p>
        </div>
        <nav className="mk-footer__cols" aria-label="Footer">
          {columns.map((col) => (
            <div key={col.title} className="mk-footer__col">
              <p className="mk-footer__heading">{col.title}</p>
              <ul>
                {col.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href}>{link.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
    </footer>
  );
}
