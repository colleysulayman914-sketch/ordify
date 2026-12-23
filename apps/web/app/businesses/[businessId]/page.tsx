import Link from 'next/link';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { SubscriptionBanner } from '@/components/dashboard/SubscriptionBanner';
import { ShopTypeForm } from '@/components/businesses/ShopTypeForm';
import { profileCompleteness } from '@/lib/shop-profile';
import { apiFetch } from '@/lib/api';
import type {
  BookingRow,
  Business,
  Category,
  ProductListResponse,
  Service,
} from '@/lib/types';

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
  let serviceCount = 0;
  let upcomingBookings = 0;
  let awaitingPayment = 0;

  if (business.subscription?.active) {
    try {
      const [products, categories, services, bookings] = await Promise.all([
        business.sellsProducts
          ? apiFetch<ProductListResponse>(
              `/businesses/${businessId}/products?page=1&pageSize=1`,
            )
          : null,
        business.sellsProducts
          ? apiFetch<Category[]>(`/businesses/${businessId}/categories`)
          : [],
        business.offersServices
          ? apiFetch<Service[]>(`/businesses/${businessId}/services`)
          : [],
        business.offersServices
          ? apiFetch<BookingRow[]>(`/businesses/${businessId}/bookings`)
          : [],
      ]);
      if (products !== null) {
        productCount = products.total;
        lowStock = products.summary.lowStockCount;
        soldTotal = products.summary.soldTotal;
      }
      categoryCount = categories.length;
      serviceCount = services.length;
      const now = Date.now();
      const upcoming = bookings.filter(
        (booking) =>
          booking.status !== 'CANCELLED' && Date.parse(booking.endsAt) > now,
      );
      upcomingBookings = upcoming.length;
      awaitingPayment = upcoming.filter(
        (booking) => booking.status === 'PENDING_PAYMENT',
      ).length;
    } catch {
      /* subscription may still be resolving */
    }
  }

  const productTiles = [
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
  const serviceTiles = [
    {
      href: 'services',
      label: 'Services',
      value: serviceCount.toLocaleString(),
      note: serviceCount === 0 ? 'Add what customers can book' : 'Customers can book these',
      attention: false,
    },
    {
      href: 'bookings',
      label: 'Upcoming bookings',
      value: upcomingBookings.toLocaleString(),
      note:
        awaitingPayment === 0
          ? 'From today on'
          : `${awaitingPayment} waiting for payment`,
      attention: false,
    },
  ];
  const tiles = [
    ...(business.sellsProducts ? productTiles : []),
    ...(business.offersServices ? serviceTiles : []),
  ];

  const tasks = [
    {
      href: 'inbox',
      label: 'Reply to customers',
      note: 'Chats that need a person come first',
    },
    ...(business.sellsProducts
      ? [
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
        ]
      : []),
    ...(business.offersServices
      ? [
          {
            href: 'services',
            label: 'Add or edit services',
            note: 'Prices and how long each one takes',
          },
          {
            href: 'bookings',
            label: 'See bookings and set hours',
            note: 'Customers can only book when you’re open',
          },
        ]
      : []),
    {
      href: 'subscription',
      label: 'Plan and billing',
      note: 'Your trial and payments',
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
              <div className="admin-summary__wide">
                <ShopTypeForm
                  businessId={businessId}
                  category={business.category}
                  sellsProducts={business.sellsProducts}
                  offersServices={business.offersServices}
                />
              </div>
            </div>
          </div>

          <div className="admin-panel">
            <div className="admin-panel__head">
              <h2 className="admin-panel__title">Common tasks</h2>
            </div>
            <ul className="admin-list">
              {tasks.map((item) => (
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
