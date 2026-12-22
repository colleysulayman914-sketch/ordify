import { PageHeader } from '@/components/dashboard/PageHeader';
import { WhatsAppConnectForms } from '@/components/whatsapp/WhatsAppConnectForms';
import { SandboxButton } from '@/components/whatsapp/SandboxPanel';
import { formatSandboxNumber, sandboxProviderName } from '@/lib/sandbox';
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
  const sandbox = connection.sandbox;
  const providerName = sandboxProviderName(sandbox.provider);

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
              {sandbox.inUse
                ? 'Sandbox'
                : connected
                ? 'Connected'
                : connection.status === 'CODE_SENT'
                  ? 'Code sent'
                  : 'Not connected'}
            </span>
          </div>

          <div className="admin-panel__body">
            {sandbox.inUse ? (
              <div className="admin-summary">
                <div>
                  <p className="admin-summary__label">Connected through</p>
                  <p className="admin-summary__value">
                    {providerName}’s WhatsApp sandbox (testing)
                  </p>
                </div>
                <div>
                  <p className="admin-summary__label">Number customers message</p>
                  <p className="admin-summary__value">
                    {formatSandboxNumber(sandbox.number)}
                  </p>
                </div>
                <div>
                  <p className="admin-summary__label">Connected on</p>
                  <p className="admin-summary__value">
                    {formatDate(connection.connectedAt)}
                  </p>
                </div>
                <p className="admin-muted whatsapp-connect__full">
                  To chat with your shop, a customer first sends the sandbox
                  join message shown in your {providerName} dashboard to{' '}
                  {formatSandboxNumber(sandbox.number)} on WhatsApp. After that
                  your AI assistant replies, and chats, orders and bookings
                  appear here as usual.
                </p>
                <div className="whatsapp-connect__full">
                  <SandboxButton
                    businessId={businessId}
                    inUse
                    provider={sandbox.provider}
                  />
                </div>
              </div>
            ) : connected ? (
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

        {!connected && sandbox.available ? (
          <section className="admin-panel">
            <div className="admin-panel__head">
              <h2 className="admin-panel__title">
                Test with {providerName}’s WhatsApp sandbox
              </h2>
            </div>
            <div className="admin-panel__body">
              <p className="admin-muted whatsapp-connect__intro">
                While your own number waits for Meta, your shop can answer on
                {` ${providerName}’s`} shared test number,{' '}
                {formatSandboxNumber(sandbox.number)}. Customers send the
                sandbox join message once, then chat with your AI assistant as
                normal. Only one shop can use the sandbox at a time.
              </p>
              <SandboxButton
                businessId={businessId}
                inUse={false}
                provider={sandbox.provider}
              />
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
