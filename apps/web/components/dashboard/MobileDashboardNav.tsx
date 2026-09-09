'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { dashboardLinks } from '@/lib/dashboard-nav';

export function MobileDashboardNav({
  businessId,
  businessName,
}: {
  businessId: string;
  businessName: string;
}) {
  const pathname = usePathname();
  const base = `/businesses/${businessId}`;

  return (
    <div className="mobile-dashboard-nav md:hidden">
      <div className="mobile-dashboard-nav__header">
        <p className="mobile-dashboard-nav__label">Business</p>
        <p className="mobile-dashboard-nav__name">{businessName}</p>
      </div>
      <nav className="mobile-dashboard-nav__tabs" aria-label="Business sections">
        {dashboardLinks.map((link) => {
          const href = link.href === '' ? base : `${base}${link.href}`;
          const active =
            link.href === ''
              ? pathname === base
              : pathname.startsWith(`${base}${link.href}`);
          return (
            <Link
              key={link.href}
              href={href}
              className={`mobile-dashboard-nav__tab${active ? ' mobile-dashboard-nav__tab--active' : ''}`}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
      <Link href="/businesses" className="mobile-dashboard-nav__back">
        ← All businesses
      </Link>
    </div>
  );
}
