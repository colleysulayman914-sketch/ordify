'use client';

import { useActionState } from 'react';
import {
  startSandbox,
  stopSandbox,
  type WhatsAppActionState,
} from '@/lib/actions/whatsapp';
import { sandboxProviderName, type SandboxProvider } from '@/lib/sandbox';

const initial: WhatsAppActionState = { error: null };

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
