import Link from 'next/link';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { SubscriptionBanner } from '@/components/dashboard/SubscriptionBanner';
import { apiFetch } from '@/lib/api';
import type { Business, Category, ProductListResponse } from '@/lib/types';

type PageProps = {
  params: Promise<{ businessId: string }>;
};

export default async function BusinessHomePage({ params }: PageProps) {
  const { businessId } = await params;
  const business = await apiFetch<Business>(`/businesses/${businessId}`);

  let productCount = 0;
  let categoryCount = 0;
  let lowStock = 0;
  let soldTotal = 0;

  if (business.subscription?.active) {
    try {
      const [products, categories] = await Promise.all([
        apiFetch<ProductListResponse>(
          `/businesses/${businessId}/products?page=1&pageSize=100`,
        ),
        apiFetch<Category[]>(`/businesses/${businessId}/categories`),
      ]);
      productCount = products.total;
      categoryCount = categories.length;
      lowStock = products.items.filter(
        (product) => (product.inventory?.available ?? 0) <= product.minStock,
      ).length;
      soldTotal = products.items.reduce(
        (sum, product) => sum + (product.inventory?.sold ?? 0),
        0,
      );
    } catch {
      /* subscription may still be resolving */
    }
  }

  const tiles = [
    {
      href: 'products',
      label: 'Products',
      tone: 'cyan' as const,
      value: productCount.toLocaleString(),
      period: 'Catalogue',
      delta: `${categoryCount} categories`,
      up: true,
    },
    {
      href: 'inventory',
      label: 'Low Stock',
      tone: 'orange' as const,
      value: lowStock.toLocaleString(),
      period: 'Alerts',
      delta: 'Needs attention',
      up: false,
    },
    {
      href: 'inventory',
      label: 'Units Sold',
      tone: 'teal' as const,
      value: soldTotal.toLocaleString(),
      period: 'Lifetime',
      delta: 'Inventory sold',
      up: true,
    },
  ];

  let productCount = 0;
  let categoryCount = 0;
  let lowStock = 0;
  let soldTotal = 0;

  if (business.subscription?.active) {
    try {
      const [products, categories] = await Promise.all([
        apiFetch<ProductListResponse>(
          `/businesses/${businessId}/products?page=1&pageSize=1`,
        ),
        apiFetch<Category[]>(`/businesses/${businessId}/categories`),
      ]);
      productCount = products.total;
      categoryCount = categories.length;
      lowStock = products.summary.lowStockCount;
      soldTotal = products.summary.soldTotal;
    } catch {
      /* subscription may still be resolving */
    }
  }

  const tiles = [
    {
      href: 'products',
      label: 'Products',
      tone: 'cyan' as const,
      value: productCount.toLocaleString(),
      period: 'Catalogue',
      delta: `${categoryCount} categories`,
      up: true,
    },
    {
      href: 'inventory',
      label: 'Low Stock',
      tone: 'orange' as const,
      value: lowStock.toLocaleString(),
      period: 'Alerts',
      delta: 'Needs attention',
      up: false,
    },
    {
      href: 'inventory',
      label: 'Units Sold',
      tone: 'teal' as const,
      value: soldTotal.toLocaleString(),
      period: 'Lifetime',
      delta: 'Inventory sold',
      up: true,
    },
  ];

  return (
    <div>
      <PageHeader
        title="Dashboard"
        crumbs={[
          { label: 'Dashboard', href: `/businesses/${businessId}` },
          { label: business.name },
        ]}
      />

      <div className="admin-main">
        <SubscriptionBanner businessId={businessId} subscription={business.subscription} />

        <div className="admin-stat-grid">
          {tiles.map((tile) => (
            <Link
              key={`${tile.href}-${tile.label}`}
              href={`/businesses/${businessId}/${tile.href}`}
              className={`admin-stat-card admin-stat-card--${tile.tone}`}
            >
              <div className="admin-stat-card__chart">
                <span className={`admin-stat-card__delta${tile.up ? '' : ' admin-stat-card__delta--down'}`}>
                  {tile.delta}
                </span>
                <div className="admin-stat-card__bars" aria-hidden>
                  {[40, 65, 45, 80, 55, 70, 48, 88].map((h, i) => (
                    <span key={i} style={{ height: `${h}%` }} />
                  ))}
                </div>
              </div>
              <div className="admin-stat-card__body">
                <p className="admin-stat-card__period">{tile.period}</p>
                <h3 className="admin-stat-card__label">{tile.label}</h3>
                <p className="admin-stat-card__value">{tile.value}</p>
              </div>
            </Link>
          ))}
        </div>

        <div className="admin-panels-grid">
          <div className="admin-panel">
            <div className="admin-panel__head">
              <h2 className="admin-panel__title">Business Summary</h2>
            </div>
            <div className="admin-panel__body admin-summary">
              <div>
                <p className="admin-summary__label">Name</p>
                <p className="admin-summary__value">{business.name}</p>
              </div>
              <div>
                <p className="admin-summary__label">Slug</p>
                <p className="admin-summary__value">{business.slug}</p>
              </div>
              <div>
                <p className="admin-summary__label">WhatsApp</p>
                <p className="admin-summary__value">
                  {business.whatsappPhoneNumberId ?? 'Not connected'}
                </p>
              </div>
              <div>
                <p className="admin-summary__label">Plan</p>
                <p className="admin-summary__value">
                  {business.subscription?.active
                    ? business.subscription.onTrial
                      ? 'Starter trial'
                      : business.subscription.planTier
                    : 'Inactive'}
                </p>
              </div>
            </div>
          </div>

          <div className="admin-panel">
            <div className="admin-panel__head">
              <h2 className="admin-panel__title">Quick Links</h2>
            </div>
            <ul className="admin-list">
              {[
                { href: 'products', label: 'Manage products' },
                { href: 'categories', label: 'Manage categories' },
                { href: 'inventory', label: 'Adjust inventory' },
                { href: 'subscription', label: 'Subscription & billing' },
              ].map((item) => (
                <li key={item.href}>
                  <Link
                    href={`/businesses/${businessId}/${item.href}`}
                    className="admin-list__item"
                  >
                    <span className="admin-list__title">{item.label}</span>
                    <span className="admin-list__meta">Open →</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
