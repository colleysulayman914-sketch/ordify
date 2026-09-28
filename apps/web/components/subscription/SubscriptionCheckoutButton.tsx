'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useState, type FormEvent } from 'react';
import {
  MOBILE_MONEY_ACCOUNT_LENGTH,
  MobileMoneyFields,
} from '@/components/pay/MobileMoneyFields';
import {
  getSubscriptionStatus,
  startSubscriptionCheckout,
} from '@/lib/actions/subscription';
import type { SubscriptionSummary } from '@/lib/types';

function isPaidBusinessPlan(status: SubscriptionSummary) {
  return (
    status.planTier === 'BUSINESS' &&
    status.status === 'ACTIVE' &&
    !status.onTrial
  );
}

type Phase = 'form' | 'waiting' | 'done';

export function SubscriptionCheckoutButton({
  businessId,
}: {
  businessId: string;
}) {
  const router = useRouter();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [network, setNetwork] = useState('wave');
  const [accountNumber, setAccountNumber] = useState('');
  const [phase, setPhase] = useState<Phase>('form');
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && phase !== 'waiting') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, phase]);

  useEffect(() => {
    if (!open || phase !== 'waiting') return;
    let stopped = false;
    const poll = async () => {
      const status = await getSubscriptionStatus(businessId);
      if (stopped) return;
      if (isPaidBusinessPlan(status)) {
        setPhase('done');
        setMessage('Payment received. Your Business plan is active.');
        router.refresh();
      }
    };
    void poll();
    const timer = window.setInterval(() => {
      void poll();
    }, 3000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [open, phase, businessId, router]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (accountNumber.length !== MOBILE_MONEY_ACCOUNT_LENGTH || submitting) return;
    setSubmitting(true);
    setMessage(null);
    const result = await startSubscriptionCheckout(businessId, {
      interval: 'MONTHLY',
      network,
      accountNumber,
    });
    setSubmitting(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    setAccountNumber('');
    setPhase('waiting');
    setMessage(
      result.checkout.confirming
        ? 'We are confirming this payment. Do not pay again.'
        : 'Approve the prompt on your phone. This page updates when the payment is confirmed.',
    );
  }

  function close() {
    setOpen(false);
    setPhase('form');
    setMessage(null);
    setAccountNumber('');
  }

  return (
    <>
      <button type="button" className="btn-primary" onClick={() => setOpen(true)}>
        Subscribe
      </button>
      {open ? (
        <div className="admin-modal" role="presentation">
          <button
            type="button"
            className="admin-modal__backdrop"
            aria-label="Close checkout"
            onClick={() => {
              if (phase !== 'waiting') close();
            }}
          />
          <div
            className="admin-modal__dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
          >
            <div className="admin-modal__head">
              <h2 id={titleId} className="admin-modal__title">
                Subscribe — 999 GMD
              </h2>
            </div>
            <form className="admin-modal__body admin-form-grid" onSubmit={onSubmit}>
              {phase === 'form' ? (
                <MobileMoneyFields
                  network={network}
                  accountNumber={accountNumber}
                  disabled={submitting}
                  onNetwork={setNetwork}
                  onAccountNumber={setAccountNumber}
                />
              ) : null}
              {message !== null ? (
                <p className="admin-muted admin-form-grid__full">{message}</p>
              ) : null}
              <div className="admin-modal__actions admin-form-grid__full">
                {phase === 'done' ? (
                  <button type="button" className="btn-primary" onClick={close}>
                    Done
                  </button>
                ) : phase === 'waiting' ? (
                  <button type="button" className="btn-outline" onClick={close}>
                    Close
                  </button>
                ) : (
                  <>
                    <button type="button" className="btn-outline" onClick={close}>
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="btn-primary"
                      disabled={
                        submitting ||
                        accountNumber.length !== MOBILE_MONEY_ACCOUNT_LENGTH
                      }
                    >
                      {submitting ? 'Sending…' : 'Pay 999 GMD'}
                    </button>
                  </>
                )}
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
