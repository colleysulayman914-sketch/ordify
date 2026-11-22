import { PageHeader } from '@/components/dashboard/PageHeader';
import { ServiceForm } from '@/components/bookings/ServiceForm';
import { ServiceRow } from '@/components/bookings/ServiceRow';
import { apiFetch } from '@/lib/api';
import { requireActiveSubscription } from '@/lib/subscription-guard';
import type { Service } from '@/lib/types';

type PageProps = {
  params: Promise<{ businessId: string }>;
};

export default async function ServicesPage({ params }: PageProps) {
  const { businessId } = await params;
  await requireActiveSubscription(businessId);
  const services = await apiFetch<Service[]>(
    `/businesses/${businessId}/services`,
  );

  return (
    <div>
      <PageHeader
        title="Services"
        crumbs={[
          { label: 'Dashboard', href: `/businesses/${businessId}` },
          { label: 'Services' },
        ]}
      />
      <div className="admin-main">
        <div className="admin-panels-grid">
          <section className="admin-panel">
            <div className="admin-panel__head">
              <h2 className="admin-panel__title">Your services</h2>
            </div>
            <div className="admin-panel__body">
              {services.length === 0 ? (
                <p className="admin-muted">
                  No services yet. Add what customers can book, like a haircut
                  or a fitting. Your AI assistant books them on WhatsApp.
                </p>
              ) : (
                <ul className="service-list">
                  {services.map((service) => (
                    <ServiceRow
                      key={service.id}
                      businessId={businessId}
                      service={service}
                    />
                  ))}
                </ul>
              )}
            </div>
          </section>
          <section className="admin-panel">
            <div className="admin-panel__head">
              <h2 className="admin-panel__title">Add a service</h2>
            </div>
            <div className="admin-panel__body">
              <ServiceForm businessId={businessId} />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
