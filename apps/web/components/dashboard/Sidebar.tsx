'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { DashboardNavIcon } from '@/components/icons/DashboardNavIcon';
import { Logo } from '@/components/marketing/Logo';
import { linksFor } from '@/lib/dashboard-nav';

export type SidebarBusiness = {
  id: string;
  name: string;
};

export function SidebarMenu({
  businessId,
  businesses,
  serviceBusiness = false,
}: {
  businessId: string;
  businesses: SidebarBusiness[] | null;
  serviceBusiness?: boolean;
}) {
  const pathname = usePathname();
  const base = `/businesses/${businessId}`;
  const listed = [...(businesses ?? [])].sort((a, b) =>
    a.name.localeCompare(b.name),
  );

  return (
    <>
      <nav className="admin-sidebar__nav" aria-label="Business navigation">
        {linksFor(serviceBusiness).map((link) => {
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
      {businesses !== null ? (
        <nav className="admin-sidebar__businesses" aria-label="All businesses">
          <Link
            href="/businesses/all"
            className={`admin-sidebar__section admin-sidebar__section-link${
              pathname === '/businesses/all'
                ? ' admin-sidebar__section-link--active'
                : ''
            }`}
          >
            Businesses
          </Link>
          {listed.length === 0 ? (
            <p className="admin-sidebar__empty">No businesses yet</p>
          ) : (
            listed.map((business) => (
              <Link
                key={business.id}
                href={`/businesses/${business.id}`}
                className={`admin-nav__link${
                  pathname === `/businesses/${business.id}` ||
                  pathname.startsWith(`/businesses/${business.id}/`)
                    ? ' admin-nav__link--active'
                    : ''
                }`}
              >
                <span className="admin-sidebar__business-name">
                  {business.name}
                </span>
              </Link>
            ))
          )}
        </nav>
      ) : null}
    </>
  );
}

export function Sidebar({
  businessId,
  businesses,
  serviceBusiness = false,
}: {
  businessId: string;
  businesses: SidebarBusiness[] | null;
  serviceBusiness?: boolean;
}) {
  return (
    <aside className="admin-sidebar">
      <div className="admin-sidebar__brand">
        <Logo size="sidebar" className="admin-sidebar__logo" />
      </div>
      <SidebarMenu
        businessId={businessId}
        businesses={businesses}
        serviceBusiness={serviceBusiness}
      />
    </aside>
  );
}
