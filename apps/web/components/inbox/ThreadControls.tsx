'use client';

import { useActionState, useEffect, useRef } from 'react';
import { keepValuesOnSubmit } from '@/lib/forms';
import {
  handBackConversation,
  sendStaffReply,
  takeOverConversation,
  type InboxActionState,
} from '@/lib/actions/inbox';

const initial: InboxActionState = { error: null, sentAt: null };

export function HandOffButton({
  businessId,
  conversationId,
  handedOff,
}: {
  businessId: string;
  conversationId: string;
  handedOff: boolean;
}) {
  const [state, action, pending] = useActionState(
    async () =>
      handedOff
        ? handBackConversation(businessId, conversationId)
        : takeOverConversation(businessId, conversationId),
    initial,
  );
  return (
    <form
      onSubmit={keepValuesOnSubmit(action)}
      className="inbox-thread__handoff"
    >
      <button
        type="submit"
        className={handedOff ? 'btn-outline' : 'btn-primary'}
        disabled={pending}
      >
        {handedOff ? 'Hand back to AI' : 'Take over chat'}
      </button>
      {state.error !== null ? (
        <span role="alert" className="whatsapp-connect__error">
          {state.error}
        </span>
      ) : null}
    </form>
  );
}

export function ReplyForm({
  businessId,
  conversationId,
  canReply,
}: {
  businessId: string;
  conversationId: string;
  canReply: boolean;
}) {
  const [state, action, pending] = useActionState(
    sendStaffReply.bind(null, businessId, conversationId),
    initial,
  );
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.sentAt !== null) formRef.current?.reset();
  }, [state.sentAt]);

  if (!canReply) {
    return (
      <p className="admin-muted inbox-thread__closed">
        WhatsApp only allows replies within 24 hours of the customer&apos;s last
        message. You can reply again when they write back.
      </p>
    );
  }

  return (
    <form
      ref={formRef}
      onSubmit={keepValuesOnSubmit(action)}
      className="inbox-reply"
    >
      <label className="visually-hidden" htmlFor="inbox-reply-body">
        Reply
      </label>
      <textarea
        id="inbox-reply-body"
        name="body"
        className="input inbox-reply__input"
        rows={2}
        placeholder="Write a reply… (sending takes the chat over from the AI)"
        required
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }
        }}
      />
      <button type="submit" className="btn-primary" disabled={pending}>
        {pending ? 'Sending…' : 'Send'}
      </button>
      {state.error !== null ? (
        <p role="alert" className="whatsapp-connect__error">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
