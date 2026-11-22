import Link from 'next/link';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { AutoRefresh } from '@/components/inbox/AutoRefresh';
import { HandOffButton, ReplyForm } from '@/components/inbox/ThreadControls';
import { apiFetch } from '@/lib/api';
import { requireActiveSubscription } from '@/lib/subscription-guard';
import type { ConversationSummary, ConversationThread } from '@/lib/types';

type PageProps = {
  params: Promise<{ businessId: string }>;
  searchParams: Promise<{ c?: string }>;
};

const SENDER_LABELS = {
  customer: 'Customer',
  ai: 'AI assistant',
  staff: 'Team',
  system: 'Ordify',
} as const;

function customerName(customer: { name: string | null; phone: string }) {
  return customer.name ?? `+${customer.phone}`;
}

function formatTime(iso: string) {
  const date = new Date(iso);
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  return sameDay
    ? date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export default async function InboxPage({ params, searchParams }: PageProps) {
  const { businessId } = await params;
  const { c: selectedId } = await searchParams;
  await requireActiveSubscription(businessId);

  const conversations = await apiFetch<ConversationSummary[]>(
    `/businesses/${businessId}/conversations`,
  );
  const activeId = selectedId ?? conversations[0]?.id;
  const thread =
    activeId !== undefined
      ? await apiFetch<ConversationThread>(
          `/businesses/${businessId}/conversations/${activeId}`,
        )
      : null;
  const waiting = conversations.filter((c) => c.status === 'HANDED_OFF').length;

  return (
    <div>
      <AutoRefresh />
      <PageHeader
        title="Inbox"
        crumbs={[
          { label: 'Dashboard', href: `/businesses/${businessId}` },
          { label: 'Inbox' },
        ]}
      />

      <div className="admin-main">
        {conversations.length === 0 ? (
          <section className="admin-panel">
            <div className="admin-panel__body">
              <p className="admin-muted">
                No customer chats yet. When customers message your WhatsApp
                number, their conversations appear here.
              </p>
            </div>
          </section>
        ) : (
          <div className="inbox">
            <aside className="admin-panel inbox-list" aria-label="Conversations">
              <div className="admin-panel__head">
                <h2 className="admin-panel__title">Chats</h2>
                {waiting > 0 ? (
                  <span className="inbox-badge">{waiting} waiting</span>
                ) : null}
              </div>
              <ul className="inbox-list__items">
                {conversations.map((conversation) => (
                  <li key={conversation.id}>
                    <Link
                      href={`/businesses/${businessId}/inbox?c=${conversation.id}`}
                      className={`inbox-list__item${
                        conversation.id === activeId
                          ? ' inbox-list__item--active'
                          : ''
                      }`}
                      aria-current={
                        conversation.id === activeId ? 'page' : undefined
                      }
                    >
                      <span className="inbox-list__top">
                        <span className="inbox-list__name">
                          {customerName(conversation.customer)}
                        </span>
                        <span className="inbox-list__time">
                          {formatTime(conversation.lastActivityAt)}
                        </span>
                      </span>
                      <span className="inbox-list__preview">
                        {conversation.status === 'HANDED_OFF' ? (
                          <span className="inbox-tag">Needs a person</span>
                        ) : null}
                        {conversation.lastMessage?.body ?? 'No messages yet'}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </aside>

            {thread !== null ? (
              <section
                className="admin-panel inbox-thread"
                aria-label={`Chat with ${customerName(thread.customer)}`}
              >
                <div className="admin-panel__head inbox-thread__head">
                  <div>
                    <h2 className="admin-panel__title">
                      {customerName(thread.customer)}
                    </h2>
                    <p className="admin-muted inbox-thread__sub">
                      +{thread.customer.phone} ·{' '}
                      {thread.status === 'HANDED_OFF'
                        ? 'Your team is handling this chat; the AI is paused'
                        : 'The AI assistant is replying'}
                    </p>
                  </div>
                  <HandOffButton
                    businessId={businessId}
                    conversationId={thread.id}
                    handedOff={thread.status === 'HANDED_OFF'}
                  />
                </div>
                <ol className="inbox-thread__messages">
                  {thread.messages.map((message) => (
                    <li
                      key={message.id}
                      className={`inbox-msg inbox-msg--${message.sender}`}
                    >
                      <span className="inbox-msg__meta">
                        {SENDER_LABELS[message.sender]} ·{' '}
                        {formatTime(message.createdAt)}
                      </span>
                      <span className="inbox-msg__body">
                        {message.body ??
                          (message.type === 'LOCATION'
                            ? 'Shared a location'
                            : 'Sent a message type that can’t be shown here')}
                      </span>
                    </li>
                  ))}
                </ol>
                <ReplyForm
                  businessId={businessId}
                  conversationId={thread.id}
                  canReply={thread.canReply}
                />
              </section>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
