import Link from 'next/link';
import type { CSSProperties } from 'react';
import { ArrowIcon } from '@/components/marketing/ArrowIcon';
import { Scribble } from '@/components/marketing/Scribble';

/**
 * Four things Ordify does, each shown with a small, faithful piece of the
 * product rather than an icon. On wide screens the cards pin and stack as
 * you scroll, beside a pinned headline. Not numbered: they are not a sequence.
 */
export function WhatItDoes() {
  return (
    <section id="what-it-does" className="mk-section" aria-labelledby="what-title">
      <div className="mk-wrap">
        <div className="mk-dark">
          <div className="mk-dark__intro" data-reveal>
            <h2 id="what-title" className="mk-h2">
              It works the way a good <Scribble>shop assistant</Scribble> does.
            </h2>
            <p>
              Ordify knows your prices, your stock and your opening hours, and
              it answers every chat the moment it arrives.
            </p>
            <Link href="/register" className="btn-primary btn-pill">
              Try it free
              <ArrowIcon />
            </Link>
          </div>

          <div className="mk-stack">
            <article
              className="mk-stack__card mk-tint--chat"
              style={{ '--i': 0 } as CSSProperties}
            >
              <div className="mk-stack__copy">
                <h3 className="mk-h3">It bargains, but never below your price</h3>
                <p>
                  Give a product a first price and a last price. When a
                  customer pushes back, Ordify comes down a step at a time, the
                  way you would at the market. It never goes under your last
                  price and never tells anyone what it is.
                </p>
              </div>
              <div className="mk-panel mk-ladder" aria-label="Bargaining example">
                <p className="mk-panel__caption">Blue ankara dress</p>
                <ol className="mk-ladder__steps">
                  <li>
                    <span>Listed</span>
                    <strong>D1,000</strong>
                  </li>
                  <li>
                    <span>Customer offers D700</span>
                    <strong>D900</strong>
                  </li>
                  <li className="mk-ladder__deal">
                    <span>Customer offers D850</span>
                    <strong>Sold at D850</strong>
                  </li>
                </ol>
                <p className="mk-ladder__floor">
                  Your last price, D700, stays private.
                </p>
              </div>
            </article>

            <article
              className="mk-stack__card mk-tint--paper"
              style={{ '--i': 1 } as CSSProperties}
            >
              <div className="mk-stack__copy">
                <h3 className="mk-h3">Barbers, salons and tailors get bookings</h3>
                <p>
                  Add your services and opening hours, and say how many
                  customers you can take at once. Ordify offers free times in
                  the chat, books the slot and adds it to your bookings page. It
                  never double-books a chair.
                </p>
              </div>
              <div className="mk-panel mk-slots" aria-label="Booking times example">
                <p className="mk-panel__caption">Haircut, Saturday</p>
                <ul className="mk-slots__grid">
                  <li>09:00</li>
                  <li data-taken="true">09:30</li>
                  <li data-taken="true">10:00</li>
                  <li data-picked="true">10:30</li>
                  <li>11:00</li>
                  <li>11:30</li>
                </ul>
                <p className="mk-slots__note">
                  Lamin picked 10:30. Full times can&apos;t be booked.
                </p>
              </div>
            </article>

            <article
              className="mk-stack__card mk-tint--red"
              style={{ '--i': 2 } as CSSProperties}
            >
              <div className="mk-stack__copy">
                <h3 className="mk-h3">You can step in whenever you want</h3>
                <p>
                  Every chat shows up in your inbox. When a customer asks for a
                  person, the chat moves to the top and the assistant goes
                  quiet. Reply from the dashboard, then hand it back when
                  you&apos;re done.
                </p>
              </div>
              <div className="mk-panel mk-inbox" aria-label="Inbox example">
                <div className="mk-inbox__row mk-inbox__row--waiting">
                  <span className="mk-inbox__name">Fatou J.</span>
                  <span className="mk-inbox__tag">Needs a person</span>
                  <span className="mk-inbox__text">
                    Can I change the colour after paying?
                  </span>
                </div>
                <div className="mk-inbox__row">
                  <span className="mk-inbox__name">Modou S.</span>
                  <span className="mk-inbox__text">Thanks, see you Saturday!</span>
                </div>
                <div className="mk-inbox__row">
                  <span className="mk-inbox__name">Isatou B.</span>
                  <span className="mk-inbox__text">How much is the 5 kg rice?</span>
                </div>
              </div>
            </article>

            <article
              className="mk-stack__card mk-tint--sky"
              style={{ '--i': 3 } as CSSProperties}
            >
              <div className="mk-stack__copy">
                <h3 className="mk-h3">Paid in dalasi, by mobile money</h3>
                <p>
                  When an order is ready, the customer gets a payment link for
                  Wave or card through Modem Pay. Stock is held while they pay,
                  and the order is marked paid the moment the money arrives.
                </p>
              </div>
              <div className="mk-panel mk-receipt" aria-label="Paid order example">
                <p className="mk-panel__caption">Order for Kololi</p>
                <dl className="mk-receipt__lines">
                  <div>
                    <dt>Blue ankara dress, M</dt>
                    <dd>D850</dd>
                  </div>
                  <div>
                    <dt>Delivery</dt>
                    <dd>D0</dd>
                  </div>
                  <div className="mk-receipt__total">
                    <dt>Total</dt>
                    <dd>D850</dd>
                  </div>
                </dl>
                <p className="mk-receipt__paid">Paid with Wave</p>
              </div>
            </article>
          </div>
        </div>
      </div>
    </section>
  );
}
