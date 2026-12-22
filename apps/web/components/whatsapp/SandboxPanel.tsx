'use client';

import { useActionState } from 'react';
import {
  startSandbox,
  stopSandbox,
  type WhatsAppActionState,
} from '@/lib/actions/whatsapp';

const initial: WhatsAppActionState = { error: null };

export type SandboxProvider = 'vonage' | 'twilio' | null;

/** "Vonage" / "Twilio" for labels. */
export function sandboxProviderName(provider: SandboxProvider): string {
  return provider === 'vonage' ? 'Vonage' : 'Twilio';
}

/** "+14157386102" → "+1 415 738 6102" (other numbers stay as they are). */
export function formatSandboxNumber(number: string | null): string {
  if (number === null) return '—';
  const us = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(number);
  return us !== null ? `+1 ${us[1]} ${us[2]} ${us[3]}` : number;
}

/** Turns the WhatsApp sandbox on or off for this shop. */
export function SandboxButton({
  businessId,
  inUse,
  provider,
}: {
  businessId: string;
  inUse: boolean;
  provider: SandboxProvider;
}) {
  const [state, action, pending] = useActionState(
    (inUse ? stopSandbox : startSandbox).bind(null, businessId),
    initial,
  );

  return (
    <form action={action} className="whatsapp-sandbox__action">
      {state.error !== null ? (
        <p role="alert" className="whatsapp-connect__error">
          {state.error}
        </p>
      ) : null}
      <button
        type="submit"
        className={inUse ? 'btn-outline' : 'btn-primary'}
        disabled={pending}
      >
        {pending
          ? 'Please wait…'
          : inUse
            ? 'Stop using the sandbox'
            : `Use ${sandboxProviderName(provider)}’s WhatsApp sandbox`}
      </button>
    </form>
  );
}
