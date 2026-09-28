'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { DashboardNavIcon } from '@/components/icons/DashboardNavIcon';
import { Logo } from '@/components/marketing/Logo';
import { dashboardLinks } from '@/lib/dashboard-nav';

export function Sidebar({ businessId }: { businessId: string }) {
  const pathname = usePathname();
  const base = `/businesses/${businessId}`;

  return (
    <aside className="admin-sidebar">
      <div className="admin-sidebar__brand">
        <Logo size="sidebar" className="admin-sidebar__logo" />
      </div>

      <nav className="admin-sidebar__nav" aria-label="Business navigation">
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
              className={`admin-nav__link${active ? ' admin-nav__link--active' : ''}`}
            >
              <DashboardNavIcon name={link.icon} />
              <span>{link.label}</span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
