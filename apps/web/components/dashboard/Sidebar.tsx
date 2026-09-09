'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { dashboardLinks } from '@/lib/dashboard-nav';

export function Sidebar({ businessId, businessName }: { businessId: string; businessName: string }) {
  const pathname = usePathname();
  const base = `/businesses/${businessId}`;

  return (
    <aside className="dashboard-sidebar hidden w-64 shrink-0 flex-col border-r border-[var(--border)] bg-white md:flex">
      <div className="border-b border-[var(--border)] px-5 py-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">Business</p>
        <p className="mt-1 truncate font-semibold text-[var(--text-dark)]">{businessName}</p>
      </div>
      <nav className="flex-1 space-y-1 p-3">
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
              className={`block rounded-lg px-3 py-2 text-sm font-medium transition ${active ? 'bg-[var(--accent-soft)] text-[var(--brand-red)]' : 'text-[var(--text-muted)] hover:bg-[var(--accent-soft)]'}`}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-[var(--border)] p-3">
        <Link
          href="/businesses"
          className="block rounded-lg px-3 py-2 text-sm font-medium text-[var(--text-muted)] hover:bg-[var(--accent-soft)]"
        >
          ← All businesses
        </Link>
      </div>
    </aside>
  );
}
