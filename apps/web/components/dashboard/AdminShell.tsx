'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { Sidebar } from '@/components/dashboard/Sidebar';
import { DashboardNavIcon } from '@/components/icons/DashboardNavIcon';
import { Logo } from '@/components/marketing/Logo';
import { dashboardLinks } from '@/lib/dashboard-nav';

export function AdminShell({
  businessId,
  businessName,
  userName,
  avatarUrl,
  children,
}: {
  businessId: string;
  businessName: string;
  userName: string;
  avatarUrl?: string | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const base = `/businesses/${businessId}`;

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  return (
    <div className={`admin-shell${mobileOpen ? ' admin-shell--nav-open' : ''}`}>
      <Sidebar businessId={businessId} businessName={businessName} />

      {mobileOpen && (
        <button
          type="button"
          className="admin-shell__backdrop"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <div className="admin-shell__drawer">
        <div className="admin-sidebar__brand">
          <Logo size="sidebar" className="admin-sidebar__logo" />
        </div>
        <div className="admin-sidebar__profile">
          <div className="admin-sidebar__avatar" aria-hidden>
            {businessName.slice(0, 1).toUpperCase()}
          </div>
          <div>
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
      </div>

      <div className="admin-body">
        <DashboardHeader
          userName={userName}
          avatarUrl={avatarUrl}
          onMenuClick={() => setMobileOpen((open) => !open)}
        />
        <main className="admin-content">{children}</main>
      </div>
    </div>
  );
}
