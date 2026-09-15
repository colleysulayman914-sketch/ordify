'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { DashboardNavIcon } from '@/components/icons/DashboardNavIcon';
import { Logo } from '@/components/marketing/Logo';
import { dashboardLinks } from '@/lib/dashboard-nav';

export function Sidebar({ businessId, businessName }: { businessId: string; businessName: string }) {
  const pathname = usePathname();
  const base = `/businesses/${businessId}`;

  return (
    <aside className="admin-sidebar">
      <div className="admin-sidebar__brand">
        <Logo size="sidebar" className="admin-sidebar__logo" />
      </div>

      <div className="admin-sidebar__profile">
        <div className="admin-sidebar__avatar" aria-hidden>
          {businessName.slice(0, 1).toUpperCase()}
        </div>
        <div className="admin-sidebar__profile-copy">
          <p className="admin-sidebar__profile-name">{businessName}</p>
          <p className="admin-sidebar__profile-role">Business dashboard</p>
        </div>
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
