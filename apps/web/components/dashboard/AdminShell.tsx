'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import {
  Sidebar,
  SidebarMenu,
  type SidebarBusiness,
} from '@/components/dashboard/Sidebar';
import { Logo } from '@/components/marketing/Logo';
import type { ShopOffering } from '@/lib/dashboard-nav';

export function AdminShell({
  businessId,
  user,
  businesses,
  offering,
  children,
}: {
  businessId: string;
  user: { name: string | null; email: string; avatarUrl: string | null };
  businesses: SidebarBusiness[] | null;
  /** Decides which of Products and Services are in the menu. */
  offering: ShopOffering;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  return (
    <div className={`admin-shell${mobileOpen ? ' admin-shell--nav-open' : ''}`}>
      <Sidebar
        businessId={businessId}
        businesses={businesses}
        offering={offering}
      />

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
        <SidebarMenu
          businessId={businessId}
          businesses={businesses}
          offering={offering}
        />
      </div>

      <div className="admin-body">
        <DashboardHeader
          user={user}
          onMenuClick={() => setMobileOpen((open) => !open)}
        />
        <main className="admin-content">{children}</main>
      </div>
    </div>
  );
}
