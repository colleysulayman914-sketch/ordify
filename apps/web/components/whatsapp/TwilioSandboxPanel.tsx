'use client';

import { useActionState } from 'react';
import {
  startTwilioSandbox,
  stopTwilioSandbox,
  type WhatsAppActionState,
} from '@/lib/actions/whatsapp';

const initial: WhatsAppActionState = { error: null };

/** "+14155238886" → "+1 415 523 8886" (other numbers stay as they are). */
export function formatSandboxNumber(number: string | null): string {
  if (number === null) return '—';
  const us = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(number);
  return us !== null ? `+1 ${us[1]} ${us[2]} ${us[3]}` : number;
}

/** Turns the Twilio WhatsApp sandbox on or off for this shop. */
export function TwilioSandboxButton({
  businessId,
  inUse,
}: {
  businessId: string;
  inUse: boolean;
}) {
  const [state, action, pending] = useActionState(
    (inUse ? stopTwilioSandbox : startTwilioSandbox).bind(null, businessId),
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
            : 'Use Twilio’s WhatsApp sandbox'}
      </button>
    </form>
  );
}
