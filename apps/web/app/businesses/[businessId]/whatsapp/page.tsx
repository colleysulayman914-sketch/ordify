import { PageHeader } from '@/components/dashboard/PageHeader';
import { WhatsAppConnectForms } from '@/components/whatsapp/WhatsAppConnectForms';
import { apiFetch } from '@/lib/api';
import type { WhatsAppConnection } from '@/lib/types';

type PageProps = {
  params: Promise<{ businessId: string }>;
};

const NAME_STATUS_LABELS: Record<string, string> = {
  APPROVED: 'Approved',
  AVAILABLE_WITHOUT_REVIEW: 'Approved',
  PENDING_REVIEW: 'Waiting for Meta review',
  DECLINED: 'Rejected by Meta',
  EXPIRED: 'Expired',
  NONE: 'Not submitted',
};

function formatDate(iso: string | null) {
  if (iso === null) return '—';
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export default async function WhatsAppPage({ params }: PageProps) {
  const { businessId } = await params;
  const connection = await apiFetch<WhatsAppConnection>(
    `/businesses/${businessId}/whatsapp`,
  );
  const connected = connection.status === 'CONNECTED';

  return (
    <div>
      <PageHeader
        title="WhatsApp"
        crumbs={[
          { label: 'Dashboard', href: `/businesses/${businessId}` },
          { label: 'WhatsApp' },
        ]}
      />

      <div className="admin-main admin-content--narrow">
        <section className="admin-panel">
          <div className="admin-panel__head">
            <h2 className="admin-panel__title">
              {connected ? 'WhatsApp is connected' : 'Connect WhatsApp'}
            </h2>
            <span
              className={`products-status ${
                connected ? 'products-status--approved' : 'products-status--draft'
              }`}
            >
              {connected
                ? 'Connected'
                : connection.status === 'CODE_SENT'
                  ? 'Code sent'
                  : 'Not connected'}
            </span>
          </div>

          <div className="admin-panel__body">
            {connected ? (
              <div className="admin-summary">
                <div>
                  <p className="admin-summary__label">Shop number</p>
                  <p className="admin-summary__value">
                    {connection.formattedPhoneNumber ?? '—'}
                  </p>
                </div>
                <div>
                  <p className="admin-summary__label">Name customers see</p>
                  <p className="admin-summary__value">
                    {connection.displayName ?? '—'}
                  </p>
                </div>
                <div>
                  <p className="admin-summary__label">Name review</p>
                  <p className="admin-summary__value">
                    {connection.nameStatus !== undefined
                      ? (NAME_STATUS_LABELS[connection.nameStatus] ??
                        connection.nameStatus)
                      : '—'}
                  </p>
                </div>
                <div>
                  <p className="admin-summary__label">Connected on</p>
                  <p className="admin-summary__value">
                    {formatDate(connection.connectedAt)}
                  </p>
                </div>
                <p className="admin-muted whatsapp-connect__full">
                  Customers can now message this number on WhatsApp and your
                  AI shopping assistant will reply.
                </p>
              </div>
            ) : (
              <>
                <p className="admin-muted whatsapp-connect__intro">
                  Customers will chat with your shop on this number. It must
                  not be signed in on the WhatsApp or WhatsApp Business app
                  on a phone. Delete that WhatsApp account first, or use a
                  new number.
                </p>
                <WhatsAppConnectForms
                  businessId={businessId}
                  connection={connection}
                />
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
