import Link from 'next/link';
import { SubscriptionBanner } from '@/components/dashboard/SubscriptionBanner';
import { apiFetch } from '@/lib/api';
import type { Business } from '@/lib/types';

type PageProps = {
  params: Promise<{ businessId: string }>;
};

export default async function BusinessHomePage({ params }: PageProps) {
  const { businessId } = await params;
  const business = await apiFetch<Business>(`/businesses/${businessId}`);

  return (
    <div>
      <h1 className="page-title">{business.name}</h1>
      <p className="page-subtitle">Slug: {business.slug}</p>

      <SubscriptionBanner businessId={businessId} subscription={business.subscription} />

      <div className="dashboard-tiles mt-8">
        {[
          { href: 'products', label: 'Products', desc: 'Manage catalogue items' },
          { href: 'categories', label: 'Categories', desc: 'Organise your products' },
          { href: 'inventory', label: 'Inventory', desc: 'Adjust stock levels' },
          { href: 'subscription', label: 'Subscription', desc: 'Platform billing status' },
        ].map((item) => (
          <Link
            key={item.href}
            href={`/businesses/${businessId}/${item.href}`}
            className="card transition hover:shadow-md"
          >
            <h2 className="font-semibold text-[var(--text-dark)]">{item.label}</h2>
            <p className="mt-1 text-sm text-[var(--text-muted)]">{item.desc}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
