import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AdminShell } from '@/components/dashboard/AdminShell';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { apiFetch } from '@/lib/api';
import { businessCategoryLabel } from '@/lib/business-categories';
import type { SidebarBusiness } from '@/components/dashboard/Sidebar';
import type { SubscriptionSummary, UserMe } from '@/lib/types';

type PlatformBusiness = SidebarBusiness & {
  slug: string;
  category: string;
  sellsProducts: boolean;
  offersServices: boolean;
  createdAt: string;
  memberCount: number;
  productCount: number;
  orderCount: number;
  subscription: SubscriptionSummary | null;
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function planLabel(subscription: SubscriptionSummary | null) {
  if (subscription === null) return 'None';
  if (subscription.onTrial) return 'Starter trial';
  if (subscription.active && subscription.planTier === 'BUSINESS')
    return 'Business';
  if (subscription.active) return subscription.planTier;
  return 'Inactive';
}

export default async function AllBusinessesPage() {
  const user = await apiFetch<UserMe>('/auth/me');
  if (user.platformRole !== 'SUPER_ADMIN') {
    redirect('/businesses');
  }

  const businesses = await apiFetch<PlatformBusiness[]>('/businesses');
  const shellBusinessId = businesses[0]?.id ?? '';

  return (
    <AdminShell
      businessId={shellBusinessId}
      businesses={businesses}
      offering={{
        sellsProducts: businesses[0]?.sellsProducts ?? true,
        offersServices: businesses[0]?.offersServices ?? false,
      }}
      user={{
        name: user.name,
        email: user.email,
        avatarUrl: user.avatarUrl,
      }}
    >
      <PageHeader title="Businesses" crumbs={[{ label: 'All businesses' }]} />
      <div className="admin-main">
        <section className="admin-panel">
          <div className="admin-panel__head">
            <h2 className="admin-panel__title">
              {businesses.length}{' '}
              {businesses.length === 1 ? 'business' : 'businesses'}
            </h2>
          </div>
          {businesses.length === 0 ? (
            <p className="admin-muted" style={{ padding: 16 }}>
              No businesses are using the platform yet.
            </p>
          ) : (
            <div className="table-scroll">
              <table className="products-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Slug</th>
                    <th>Category</th>
                    <th>Plan</th>
                    <th>Members</th>
                    <th>Products</th>
                    <th>Orders</th>
                    <th>Created</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {businesses.map((business) => (
                    <tr key={business.id}>
                      <td className="products-table__name">{business.name}</td>
                      <td>{business.slug}</td>
                      <td>{businessCategoryLabel(business.category)}</td>
                      <td>{planLabel(business.subscription)}</td>
                      <td>{business.memberCount}</td>
                      <td>{business.productCount}</td>
                      <td>{business.orderCount}</td>
                      <td>{formatDate(business.createdAt)}</td>
                      <td>
                        <Link href={`/businesses/${business.id}`}>Open</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AdminShell>
  );
}
