import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { DashboardHeader } from '@/components/dashboard/DashboardHeader';
import { apiFetch } from '@/lib/api';
import type { Business, UserMe } from '@/lib/types';

export default async function BusinessesPage() {
  const [user, businesses] = await Promise.all([
    apiFetch<UserMe>('/auth/me'),
    apiFetch<Business[]>('/businesses'),
  ]);

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg-light)' }}>
      <DashboardHeader userName={user.name} />
      <main className="dashboard-page">
        <div className="page-header">
          <div className="page-header__copy">
            <h1 className="page-title">Your businesses</h1>
            <p className="page-subtitle">
              Select a shop to manage or create a new one.
            </p>
          </div>
          <Button href="/businesses/new" className="page-header__action">New business</Button>
        </div>
        <ul className="mt-8 space-y-4">
          {businesses.length === 0 && (
            <li className="card text-[var(--text-muted)]">
              No businesses yet. Create your first shop to get started.
            </li>
          )}
          {businesses.map((business) => (
            <li key={business.id}>
              <Link
                href={`/businesses/${business.id}`}
                className="card business-list-item transition hover:shadow-md"
              >
                <div className="business-list-item__copy">
                  <p className="font-semibold text-[var(--text-dark)]">{business.name}</p>
                  <p className="text-sm text-[var(--text-muted)]">{business.slug}</p>
                </div>
                <span
                  className={`business-list-item__badge rounded-full px-3 py-1 text-xs font-semibold ${
                    business.subscription?.active
                      ? 'bg-green-100 text-green-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {business.subscription?.active ? 'Active' : 'Subscription needed'}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
