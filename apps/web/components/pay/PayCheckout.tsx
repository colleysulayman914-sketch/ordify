'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  MOBILE_MONEY_ACCOUNT_LENGTH,
  MobileMoneyFields,
} from '@/components/pay/MobileMoneyFields';
import {
  loadPublicCheckout,
  submitPublicCharge,
  type PublicCheckout,
} from '@/lib/actions/payment';

function formatDalasis(amount: number, currency: string) {
  const value = Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
  return `${value} ${currency}`;
}

export function PayCheckout({ paymentId }: { paymentId: string }) {
  const [checkout, setCheckout] = useState<PublicCheckout | null>(null);
  const [network, setNetwork] = useState('wave');
  const [accountNumber, setAccountNumber] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let stopped = false;
    const load = async () => {
      const result = await loadPublicCheckout(paymentId);
      if (stopped) return;
      if (!result.ok) {
        setMissing(true);
        setMessage(result.message);
        return;
      }
      setCheckout(result.checkout);
      if (result.checkout.status === 'PAID') {
        setMessage('Payment received. You can return to WhatsApp.');
      } else if (result.checkout.confirming) {
        setMessage('We are confirming this payment. Do not pay again.');
      }
    };
    void load();
    const timer = window.setInterval(() => {
      void load();
    }, 3000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [paymentId]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (accountNumber.length !== MOBILE_MONEY_ACCOUNT_LENGTH || submitting) return;
    setSubmitting(true);
    setMessage(null);
    const result = await submitPublicCharge(paymentId, {
      network,
      accountNumber,
    });
    setSubmitting(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    setAccountNumber('');
    setCheckout(result.checkout);
    setMessage(
      result.checkout.confirming
        ? 'We are confirming this payment. Do not pay again.'
        : 'Approve the prompt on your phone. This page updates when the payment is confirmed.',
    );
  }

  const paid = checkout?.status === 'PAID';
  const expired =
    checkout !== null &&
    (checkout.status === 'EXPIRED' || checkout.status === 'CANCELLED');
  const waiting =
    checkout !== null &&
    (checkout.confirming ||
      checkout.chargeState === 'CHARGED' ||
      checkout.chargeState === 'SUBMITTING' ||
      checkout.chargeState === 'UNKNOWN');
  const showForm = checkout !== null && !paid && !expired && !waiting;

  return (
    <main className="admin-main" style={{ maxWidth: 480, margin: '0 auto', padding: 24 }}>
      <section className="admin-panel">
        <div className="admin-panel__head">
          <h1 className="admin-panel__title">Pay with mobile money</h1>
        </div>
        <form className="admin-form-grid" onSubmit={onSubmit} style={{ padding: 16 }}>
          {checkout !== null ? (
            <p className="admin-form-grid__full">
              Amount due:{' '}
              <strong>{formatDalasis(checkout.amountDalasis, checkout.currency)}</strong>
            </p>
          ) : null}
          {showForm ? (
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
          {missing && checkout === null ? (
            <p className="admin-form-grid__full">This checkout link is not available.</p>
          ) : null}
          {expired ? (
            <p className="admin-form-grid__full">
              This checkout has expired. Start a new order from WhatsApp.
            </p>
          ) : null}
          {showForm ? (
            <div className="admin-modal__actions admin-form-grid__full">
              <button
                type="submit"
                className="btn-primary"
                disabled={
                  submitting ||
                  accountNumber.length !== MOBILE_MONEY_ACCOUNT_LENGTH
                }
              >
                {submitting ? 'Sending…' : 'Pay now'}
              </button>
            </div>
          ) : null}
        </form>
      </section>
    </main>
  );
}
