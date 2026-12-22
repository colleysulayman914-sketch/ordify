'use client';

import Image from 'next/image';
import { useEffect, useState, type FormEvent } from 'react';
import { ArrowIcon } from '@/components/marketing/ArrowIcon';
import {
  MOBILE_MONEY_NETWORKS,
  cleanMobileMoneyNumber,
  isMobileMoneyNumber,
} from '@/components/pay/MobileMoneyFields';
import { BRAND_NAME, LOGO_SRC } from '@/lib/constants';
import {
  loadPublicCheckout,
  restartPublicCharge,
  submitPublicCharge,
  type PublicCheckout,
} from '@/lib/actions/payment';

function formatDalasis(amount: number) {
  return `D${Number.isInteger(amount) ? amount : amount.toFixed(2)}`;
}

/** Gambia time, e.g. "15:48". */
function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Banjul',
  });
}

function networkLabel(value: string | null) {
  return MOBILE_MONEY_NETWORKS.find((item) => item.value === value)?.label;
}

export function PayCheckout({ paymentId }: { paymentId: string }) {
  const [checkout, setCheckout] = useState<PublicCheckout | null>(null);
  const [network, setNetwork] = useState('wave');
  const [sentWith, setSentWith] = useState<string | null>(null);
  const [accountNumber, setAccountNumber] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [missing, setMissing] = useState(false);

  // Keep the shop name and purpose from the lookup when a charge reply lacks them.
  function keep(next: PublicCheckout) {
    setCheckout((previous) => ({
      ...next,
      businessName: next.businessName ?? previous?.businessName,
      purpose: next.purpose ?? previous?.purpose,
    }));
  }

  useEffect(() => {
    let stopped = false;
    const load = async () => {
      const result = await loadPublicCheckout(paymentId);
      if (stopped) return;
      if (!result.ok) {
        setMissing(true);
        return;
      }
      setMissing(false);
      keep(result.checkout);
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

  async function onRestart() {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    const result = await restartPublicCharge(paymentId);
    setSubmitting(false);
    setRedirecting(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    keep(result.checkout);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!isMobileMoneyNumber(accountNumber) || submitting) return;
    setSubmitting(true);
    setError(null);
    const result = await submitPublicCharge(paymentId, { network, accountNumber });
    setSubmitting(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setSentWith(network);
    setAccountNumber('');
    keep(result.checkout);
    // Modem Pay finishes the payment on its own page, whatever the network.
    if (result.checkout.checkoutUrl !== null) {
      setRedirecting(true);
      window.location.assign(result.checkout.checkoutUrl);
    }
  }

  const paid = checkout?.status === 'PAID';
  const expired =
    checkout !== null &&
    (checkout.status === 'EXPIRED' || checkout.status === 'CANCELLED');
  const waiting =
    checkout !== null &&
    !paid &&
    !expired &&
    (checkout.confirming ||
      checkout.chargeState === 'CHARGED' ||
      checkout.chargeState === 'SUBMITTING' ||
      checkout.chargeState === 'UNKNOWN');
  const showForm = checkout !== null && !paid && !expired && !waiting;
  const lastFailed = checkout?.status === 'FAILED';
  const wallet = networkLabel(sentWith);

  return (
    <div className="pay-page">
      <div className="pay-page__inner">
        <div className="pay-page__brand">
          <Image
            src={LOGO_SRC}
            alt={BRAND_NAME}
            width={130}
            height={35}
            style={{ height: 35, width: 'auto' }}
            priority
          />
        </div>

        <section className="pay-card" aria-live="polite">
          {missing && checkout === null ? (
            <div className="pay-state">
              <h1 className="pay-card__title">Link not available</h1>
              <p className="pay-card__text">
                This payment link does not exist. Go back to WhatsApp and ask for a
                new one.
              </p>
            </div>
          ) : checkout === null ? (
            <p className="pay-card__text">Loading your payment…</p>
          ) : (
            <>
              <header className="pay-card__head">
                {checkout.businessName !== undefined ? (
                  <span className="pay-card__shop">{checkout.businessName}</span>
                ) : null}
                <p className="pay-card__amount">
                  {formatDalasis(checkout.amountDalasis)}
                </p>
                {checkout.purpose !== undefined ? (
                  <p className="pay-card__purpose">{checkout.purpose}</p>
                ) : null}
              </header>

              {paid ? (
                <div className="pay-state pay-state--done">
                  <span className="pay-state__icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none">
                      <path
                        d="m5 12.5 4.5 4.5L19 7.5"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <h1 className="pay-card__title">Payment received</h1>
                  <p className="pay-card__text">
                    Thank you. You can go back to WhatsApp, where your confirmation
                    is waiting.
                  </p>
                </div>
              ) : expired ? (
                <div className="pay-state">
                  <h1 className="pay-card__title">This link has expired</h1>
                  <p className="pay-card__text">
                    The time to pay ran out. Message the shop on WhatsApp to start
                    again.
                  </p>
                </div>
              ) : waiting ? (
                <div className="pay-state">
                  <span className="pay-state__pulse" aria-hidden="true" />
                  {redirecting ? (
                    <>
                      <h1 className="pay-card__title">
                        Opening {wallet ?? 'the payment page'}…
                      </h1>
                      <p className="pay-card__text">
                        If nothing happens, use the button below.
                      </p>
                    </>
                  ) : checkout.checkoutUrl !== null ? (
                    <>
                      <h1 className="pay-card__title">Finish paying</h1>
                      <p className="pay-card__text">
                        Approve the payment{wallet !== undefined ? ` in ${wallet}` : ''}.
                        This page updates by itself once it&apos;s paid.
                      </p>
                    </>
                  ) : (
                    <>
                      <h1 className="pay-card__title">Confirming your payment</h1>
                      <p className="pay-card__text">
                        This page updates by itself. Please don&apos;t pay again.
                      </p>
                    </>
                  )}
                  {checkout.checkoutUrl !== null ? (
                    <a className="btn-primary btn-pill pay-card__button" href={checkout.checkoutUrl}>
                      Continue to {wallet ?? 'payment'}
                      <ArrowIcon />
                    </a>
                  ) : null}
                  {checkout.chargeState === 'CHARGED' ? (
                    <>
                      <button
                        type="button"
                        className="pay-card__link"
                        disabled={submitting}
                        onClick={() => void onRestart()}
                      >
                        {submitting
                          ? 'One moment…'
                          : 'Not enough balance? Pay another way'}
                      </button>
                      {error !== null ? <p className="pay-form__error">{error}</p> : null}
                    </>
                  ) : null}
                </div>
              ) : null}

              {showForm ? (
                <form className="pay-form" onSubmit={onSubmit}>
                  {lastFailed ? (
                    <div className="pay-failed" role="alert">
                      <strong>Your last payment did not go through.</strong>
                      <span>
                        Check that your wallet has enough balance, or choose another
                        wallet or number, then try again.
                      </span>
                    </div>
                  ) : null}
                  <fieldset className="pay-form__networks">
                    <legend className="pay-form__label">Pay with</legend>
                    {MOBILE_MONEY_NETWORKS.map((item) => (
                      <label
                        key={item.value}
                        className={`pay-network${network === item.value ? ' pay-network--on' : ''}`}
                      >
                        <input
                          type="radio"
                          name="network"
                          value={item.value}
                          checked={network === item.value}
                          disabled={submitting}
                          onChange={() => setNetwork(item.value)}
                        />
                        {item.label}
                      </label>
                    ))}
                  </fieldset>

                  <label className="pay-form__label" htmlFor="pay-number">
                    {networkLabel(network)} number
                  </label>
                  <div className="pay-phone">
                    <span className="pay-phone__code">+220</span>
                    <input
                      id="pay-number"
                      className="pay-phone__input"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      maxLength={14}
                      placeholder="7 digits"
                      value={accountNumber}
                      disabled={submitting}
                      onChange={(event) =>
                        setAccountNumber(cleanMobileMoneyNumber(event.target.value))
                      }
                    />
                  </div>

                  {error !== null ? <p className="pay-form__error">{error}</p> : null}

                  <button
                    type="submit"
                    className="btn-primary btn-pill pay-card__button"
                    disabled={
                      submitting || !isMobileMoneyNumber(accountNumber)
                    }
                  >
                    {submitting
                      ? 'Sending…'
                      : `Pay ${formatDalasis(checkout.amountDalasis)}`}
                    {submitting ? null : <ArrowIcon />}
                  </button>
                </form>
              ) : null}

              {!paid && !expired ? (
                <p className="pay-card__hold">
                  Held for you until {formatTime(checkout.expiresAt)}
                </p>
              ) : null}
            </>
          )}
        </section>

        <p className="pay-page__foot">Secure mobile-money payment by Modem Pay</p>
      </div>
    </div>
  );
}
