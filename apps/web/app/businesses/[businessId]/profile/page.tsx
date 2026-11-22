import { ShopProfileForm } from '@/components/businesses/ShopProfileForm';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { apiFetch } from '@/lib/api';
import { profileCompleteness } from '@/lib/shop-profile';
import type { Business } from '@/lib/types';

type PageProps = {
  params: Promise<{ businessId: string }>;
};

export default async function ShopProfilePage({ params }: PageProps) {
  const { businessId } = await params;
  const business = await apiFetch<Business>(`/businesses/${businessId}`);
  const complete = profileCompleteness(business.profile);

  return (
    <div>
      <PageHeader
        title="Shop profile"
        crumbs={[
          { label: 'Dashboard', href: `/businesses/${businessId}` },
          { label: 'Shop profile' },
        ]}
      />

      <div className="admin-main admin-content--narrow">
        <div className="shop-profile__intro">
          <p>
            Your WhatsApp assistant answers customers using what you write here.
            The more you fill in, the fewer chats it has to pass to you. Anything
            left empty, it will say it needs to check with the shop.
          </p>
          <div
            className="shop-profile__progress"
            role="progressbar"
            aria-valuenow={complete}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Shop profile complete"
          >
            <span style={{ width: `${complete}%` }} />
          </div>
          <p className="admin-muted">{complete}% complete</p>
        </div>

        <ShopProfileForm businessId={businessId} profile={business.profile} />
      </div>
    </div>
  );
}
