'use client';

import { useActionState, useState } from 'react';
import {
  requestWhatsAppCode,
  saveWhatsAppNumber,
  verifyWhatsAppCode,
  type WhatsAppActionState,
} from '@/lib/actions/whatsapp';
import { keepValuesOnSubmit } from '@/lib/forms';
import type { WhatsAppConnection } from '@/lib/types';

const initial: WhatsAppActionState = { error: null };

function ErrorText({ state }: { state: WhatsAppActionState }) {
  if (state.error === null) return null;
  return (
    <p role="alert" className="whatsapp-connect__error">
      {state.error}
    </p>
  );
}

function NumberForm({
  businessId,
  connection,
  onDone,
}: {
  businessId: string;
  connection: WhatsAppConnection;
  onDone?: () => void;
}) {
  const [state, action, pending] = useActionState(
    async (prev: WhatsAppActionState, formData: FormData) => {
      const next = await saveWhatsAppNumber(businessId, prev, formData);
      if (next.error === null) onDone?.();
      return next;
    },
    initial,
  );
  const national =
    connection.phoneNumber !== null && connection.countryCode !== null
      ? connection.phoneNumber.slice(connection.countryCode.length)
      : '';

  return (
    <form onSubmit={keepValuesOnSubmit(action)} className="admin-form-grid">
      <div>
        <label className="label" htmlFor="countryCode">
          Country code
        </label>
        <input
          className="input"
          id="countryCode"
          name="countryCode"
          defaultValue={`+${connection.countryCode ?? '220'}`}
          inputMode="tel"
          required
        />
      </div>
      <div>
        <label className="label" htmlFor="phoneNumber">
          WhatsApp number
        </label>
        <input
          className="input"
          id="phoneNumber"
          name="phoneNumber"
          defaultValue={national}
          placeholder="7654321"
          inputMode="tel"
          required
        />
      </div>
      <div className="admin-form-grid__full">
        <label className="label" htmlFor="displayName">
          Name customers see
        </label>
        <input
          className="input"
          id="displayName"
          name="displayName"
          defaultValue={connection.displayName ?? ''}
          placeholder="Your shop name"
        />
        <p className="admin-muted whatsapp-connect__hint">
          Meta reviews this name. Use your real shop name.
        </p>
      </div>
      <div className="admin-form-grid__full">
        <ErrorText state={state} />
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? 'Saving…' : 'Save number'}
        </button>
      </div>
    </form>
  );
}

function SendCodeForm({
  businessId,
  label,
}: {
  businessId: string;
  label: 'send' | 'resend';
}) {
  const [state, action, pending] = useActionState(
    requestWhatsAppCode.bind(null, businessId),
    initial,
  );
  return (
    <form
      onSubmit={keepValuesOnSubmit(action)}
      className="whatsapp-connect__actions"
    >
      <button
        type="submit"
        name="method"
        value="SMS"
        className={label === 'send' ? 'btn-primary' : 'btn-outline'}
        disabled={pending}
      >
        {label === 'send' ? 'Send code by SMS' : 'Resend code by SMS'}
      </button>
      <button
        type="submit"
        name="method"
        value="VOICE"
        className="btn-outline"
        disabled={pending}
      >
        Call me with the code
      </button>
      <ErrorText state={state} />
    </form>
  );
}

function VerifyForm({ businessId }: { businessId: string }) {
  const [state, action, pending] = useActionState(
    verifyWhatsAppCode.bind(null, businessId),
    initial,
  );
  return (
    <form
      onSubmit={keepValuesOnSubmit(action)}
      className="whatsapp-connect__verify"
    >
      <label className="label" htmlFor="code">
        6-digit code
      </label>
      <div className="whatsapp-connect__actions">
        <input
          className="input whatsapp-connect__code"
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          placeholder="123456"
          required
        />
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? 'Verifying…' : 'Verify and connect'}
        </button>
      </div>
      <ErrorText state={state} />
    </form>
  );
}

export function WhatsAppConnectForms({
  businessId,
  connection,
}: {
  businessId: string;
  connection: WhatsAppConnection;
}) {
  const [editing, setEditing] = useState(connection.phoneNumber === null);

  if (editing) {
    return (
      <NumberForm
        businessId={businessId}
        connection={connection}
        onDone={() => setEditing(false)}
      />
    );
  }

  return (
    <div className="whatsapp-connect">
      <div className="whatsapp-connect__number">
        <div>
          <p className="admin-summary__label">Shop number</p>
          <p className="admin-summary__value">
            {connection.formattedPhoneNumber}
          </p>
        </div>
        <button
          type="button"
          className="btn-outline"
          onClick={() => setEditing(true)}
        >
          Change number
        </button>
      </div>

      {connection.status === 'CODE_SENT' ? (
        <>
          <p className="admin-muted">
            We sent a code to {connection.formattedPhoneNumber}. Enter it below.
          </p>
          <VerifyForm businessId={businessId} />
          <SendCodeForm businessId={businessId} label="resend" />
        </>
      ) : (
        <>
          <p className="admin-muted">
            Meta will send a 6-digit code to this number to confirm it is yours.
          </p>
          <SendCodeForm businessId={businessId} label="send" />
        </>
      )}
    </div>
  );
}
