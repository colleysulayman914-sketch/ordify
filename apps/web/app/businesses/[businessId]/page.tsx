import Link from 'next/link';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { SubscriptionBanner } from '@/components/dashboard/SubscriptionBanner';
import { BusinessCategoryForm } from '@/components/businesses/BusinessCategoryForm';
import { profileCompleteness } from '@/lib/shop-profile';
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
      value: productCount.toLocaleString(),
      note: `In ${categoryCount} ${categoryCount === 1 ? 'category' : 'categories'}`,
      attention: false,
    },
    {
      href: 'inventory',
      label: 'Running low',
      value: lowStock.toLocaleString(),
      note: lowStock === 0 ? 'Nothing needs restocking' : 'Below their stock alert',
      attention: lowStock > 0,
    },
    {
      href: 'inventory',
      label: 'Units sold',
      value: soldTotal.toLocaleString(),
      note: 'Since you opened',
      attention: false,
    },
  ];

  return (
    <div>
      <PageHeader
        title={business.name}
        crumbs={[{ label: 'Overview' }]}
      />

      <div className="admin-main">
        <SubscriptionBanner businessId={businessId} subscription={business.subscription} />

        <div className="admin-stat-grid">
          {tiles.map((tile) => (
            <Link
              key={`${tile.href}-${tile.label}`}
              href={`/businesses/${businessId}/${tile.href}`}
              className={`admin-stat-card${tile.attention ? ' admin-stat-card--attention' : ''}`}
            >
              <span className="admin-stat-card__label">{tile.label}</span>
              <span className="admin-stat-card__value">{tile.value}</span>
              <span className="admin-stat-card__note">{tile.note}</span>
            </Link>
          ))}
        </div>

        <div className="admin-panels-grid">
          <div className="admin-panel">
            <div className="admin-panel__head">
              <h2 className="admin-panel__title">Your shop</h2>
            </div>
            <div className="admin-panel__body admin-summary">
              <div>
                <p className="admin-summary__label">Name</p>
                <p className="admin-summary__value">{business.name}</p>
              </div>
              <div>
                <p className="admin-summary__label">Shop address</p>
                <p className="admin-summary__value">{business.slug}</p>
              </div>
              <div>
                <p className="admin-summary__label">Category</p>
                <BusinessCategoryForm
                  businessId={businessId}
                  category={business.category}
                />
              </div>
              <div>
                <p className="admin-summary__label">WhatsApp</p>
                <p className="admin-summary__value">
                  {business.whatsappPhoneNumberId?.startsWith('vonage:') ? (
                    'Vonage sandbox · Connected'
                  ) : business.whatsappPhoneNumberId?.startsWith('twilio:') ? (
                    'Twilio sandbox · Connected'
                  ) : business.whatsappStatus === 'CONNECTED' ? (
                    `${business.whatsappPhoneNumber ?? 'Connected'} · Connected`
                  ) : (
                    <Link href={`/businesses/${businessId}/whatsapp`}>
                      {business.whatsappStatus === 'CODE_SENT'
                        ? 'Enter your code to connect'
                        : 'Not connected · Connect'}
                    </Link>
                  )}
                </p>
              </div>
              <div>
                <p className="admin-summary__label">Shop profile</p>
                <p className="admin-summary__value">
                  <Link href={`/businesses/${businessId}/profile`}>
                    {profileCompleteness(business.profile) === 100
                      ? 'Complete · Edit'
                      : `${profileCompleteness(business.profile)}% complete · Fill in`}
                  </Link>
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
              <h2 className="admin-panel__title">Common tasks</h2>
            </div>
            <ul className="admin-list">
              {[
                {
                  href: 'inbox',
                  label: 'Reply to customers',
                  note: 'Chats that need a person come first',
                },
                {
                  href: 'products',
                  label: 'Add or edit products',
                  note: 'Prices, last prices and photos',
                },
                {
                  href: 'inventory',
                  label: 'Update stock',
                  note: 'So Ordify never sells what you don’t have',
                },
                {
                  href: 'subscription',
                  label: 'Plan and billing',
                  note: 'Your trial and payments',
                },
              ].map((item) => (
                <li key={item.href}>
                  <Link
                    href={`/businesses/${businessId}/${item.href}`}
                    className="admin-list__item admin-task"
                  >
                    <span className="admin-list__title">{item.label}</span>
                    <span className="admin-task__note">{item.note}</span>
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
