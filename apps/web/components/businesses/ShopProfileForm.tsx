'use client';

import { useActionState, useState } from 'react';
import {
  updateShopProfile,
  type UpdateProfileState,
} from '@/lib/actions/businesses';
import { keepValuesOnSubmit } from '@/lib/forms';
import {
  LANGUAGE_OPTIONS,
  MAX_FAQS,
  PAYMENT_OPTIONS,
} from '@/lib/shop-profile';
import type { BusinessFaq, BusinessProfile } from '@/lib/types';

const initial: UpdateProfileState = { error: null, saved: false };

export function ShopProfileForm({
  businessId,
  profile,
}: {
  businessId: string;
  profile: BusinessProfile;
}) {
  const [state, action, pending] = useActionState(
    updateShopProfile.bind(null, businessId),
    initial,
  );
  const [faqs, setFaqs] = useState<BusinessFaq[]>(
    profile.faqs.length > 0 ? profile.faqs : [{ question: '', answer: '' }],
  );

  const updateFaq = (index: number, patch: Partial<BusinessFaq>) =>
    setFaqs((rows) =>
      rows.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    );

  // Rows left completely empty are not saved.
  const faqsToSave = faqs.filter(
    (row) => row.question.trim().length > 0 || row.answer.trim().length > 0,
  );

  return (
    <form onSubmit={keepValuesOnSubmit(action)} className="shop-profile">
      <section className="admin-panel">
        <div className="admin-panel__head">
          <h2 className="admin-panel__title">About the shop</h2>
        </div>
        <div className="admin-panel__body shop-profile__fields">
          <div>
            <label className="label" htmlFor="description">
              What do you sell or do?
            </label>
            <textarea
              className="input"
              id="description"
              name="description"
              rows={3}
              maxLength={500}
              defaultValue={profile.description ?? ''}
              placeholder="e.g. Fresh fish, rice and vegetables. Family shop since 2010, wholesale prices for restaurants."
            />
          </div>
          <div className="shop-profile__pair">
            <div>
              <label className="label" htmlFor="address">
                Area and address
              </label>
              <input
                className="input"
                id="address"
                name="address"
                maxLength={255}
                defaultValue={profile.address ?? ''}
                placeholder="e.g. Kairaba Avenue, Serrekunda"
              />
            </div>
            <div>
              <label className="label" htmlFor="landmark">
                Landmark
              </label>
              <input
                className="input"
                id="landmark"
                name="landmark"
                maxLength={255}
                defaultValue={profile.landmark ?? ''}
                placeholder="e.g. opposite the Total petrol station"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="admin-panel">
        <div className="admin-panel__head">
          <h2 className="admin-panel__title">Delivery and payment</h2>
        </div>
        <div className="admin-panel__body shop-profile__fields">
          <div>
            <label className="label" htmlFor="deliveryInfo">
              Delivery and pickup
            </label>
            <textarea
              className="input"
              id="deliveryInfo"
              name="deliveryInfo"
              rows={3}
              maxLength={1000}
              defaultValue={profile.deliveryInfo ?? ''}
              placeholder="e.g. Delivery in Serrekunda and Kanifing D50, Brikama D100, same day if you order before 2pm. Pickup at the shop is free."
            />
          </div>
          <fieldset className="shop-profile__choices">
            <legend className="label">Payments you accept</legend>
            {PAYMENT_OPTIONS.map((option) => (
              <label key={option.value} className="product-edit__toggle">
                <input
                  type="checkbox"
                  name="acceptedPayments"
                  value={option.value}
                  defaultChecked={profile.acceptedPayments.includes(
                    option.value,
                  )}
                />
                {option.label}
              </label>
            ))}
          </fieldset>
          <div>
            <label className="label" htmlFor="policies">
              Returns, refunds or deposits
            </label>
            <textarea
              className="input"
              id="policies"
              name="policies"
              rows={3}
              maxLength={1000}
              defaultValue={profile.policies ?? ''}
              placeholder="e.g. Exchanges within 3 days with the receipt. No refunds on food. Bookings need a D100 deposit."
            />
          </div>
        </div>
      </section>

      <section className="admin-panel">
        <div className="admin-panel__head">
          <h2 className="admin-panel__title">Talking to customers</h2>
        </div>
        <div className="admin-panel__body shop-profile__fields">
          <fieldset className="shop-profile__choices">
            <legend className="label">Languages your staff speak</legend>
            {LANGUAGE_OPTIONS.map((option) => (
              <label key={option.value} className="product-edit__toggle">
                <input
                  type="checkbox"
                  name="languages"
                  value={option.value}
                  defaultChecked={profile.languages.includes(option.value)}
                />
                {option.label}
              </label>
            ))}
          </fieldset>

          <fieldset className="shop-profile__faqs">
            <legend className="label">Common questions</legend>
            <p className="admin-muted whatsapp-connect__hint">
              Questions customers often ask, answered in your own words. The
              assistant uses these answers as they are.
            </p>
            {faqs.map((faq, index) => (
              <div key={index} className="shop-profile__faq">
                <input
                  className="input"
                  aria-label={`Question ${index + 1}`}
                  placeholder="Question, e.g. Are you open on Sundays?"
                  maxLength={200}
                  value={faq.question}
                  onChange={(event) =>
                    updateFaq(index, { question: event.target.value })
                  }
                />
                <textarea
                  className="input"
                  aria-label={`Answer ${index + 1}`}
                  placeholder="Answer, e.g. Yes, from 10am to 4pm."
                  rows={2}
                  maxLength={500}
                  value={faq.answer}
                  onChange={(event) =>
                    updateFaq(index, { answer: event.target.value })
                  }
                />
                <button
                  type="button"
                  className="btn-outline shop-profile__remove"
                  onClick={() =>
                    setFaqs((rows) => rows.filter((_, i) => i !== index))
                  }
                >
                  Remove
                </button>
              </div>
            ))}
            {faqs.length < MAX_FAQS ? (
              <button
                type="button"
                className="btn-outline shop-profile__add"
                onClick={() =>
                  setFaqs((rows) => [...rows, { question: '', answer: '' }])
                }
              >
                Add a question
              </button>
            ) : null}
            <input type="hidden" name="faqs" value={JSON.stringify(faqsToSave)} />
          </fieldset>
        </div>
      </section>

      <div className="shop-profile__actions">
        {state.error !== null ? (
          <p role="alert" className="whatsapp-connect__error">
            {state.error}
          </p>
        ) : null}
        <button type="submit" className="btn-primary" disabled={pending}>
          {pending ? 'Saving…' : 'Save shop profile'}
        </button>
        {state.saved && !pending ? (
          <span role="status" className="admin-muted">
            Saved. Your assistant uses this from the next message.
          </span>
        ) : null}
      </div>
    </form>
  );
}
