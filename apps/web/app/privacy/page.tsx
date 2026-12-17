import type { Metadata } from 'next';
import { Footer } from '@/components/marketing/Footer';
import { Logo } from '@/components/marketing/Logo';

export const metadata: Metadata = {
  title: 'Privacy policy · Ordify',
  description:
    'How Ordify handles the information of shop owners and the customers who chat with their shops on WhatsApp.',
};

const LAST_UPDATED = '22 November 2026';

export default function PrivacyPage() {
  return (
    <div className="mk">
      <header className="mk-wrap mk-legal__head">
        <Logo size="nav" />
      </header>
      <main className="mk-wrap mk-legal">
        <h1 className="mk-h2">Privacy policy</h1>
        <p className="mk-legal__meta">Last updated {LAST_UPDATED}</p>

        <p>
          Ordify lets shops in The Gambia sell and take bookings on WhatsApp. An
          assistant answers customers on the shop&rsquo;s behalf, takes orders
          and bookings, and sends payment links. This policy explains what
          information we handle, why, and the choices you have.
        </p>

        <h2 className="mk-h3">Who this covers</h2>
        <ul>
          <li>
            <strong>Shop owners and staff</strong> who create an Ordify account
            and use the dashboard.
          </li>
          <li>
            <strong>Customers</strong> who message a shop&rsquo;s WhatsApp number
            that is connected to Ordify.
          </li>
        </ul>

        <h2 className="mk-h3">What we collect</h2>
        <ul>
          <li>
            <strong>Shop accounts:</strong> name, email address, password (stored
            only as a secure hash), the shop&rsquo;s details, products, prices,
            services and opening hours, and the shop&rsquo;s WhatsApp number.
          </li>
          <li>
            <strong>Customers:</strong> your WhatsApp phone number and profile
            name, the messages you send to and receive from the shop, and the
            orders, bookings, delivery details and payment status that come out
            of those chats.
          </li>
          <li>
            <strong>Payments:</strong> payments are handled by Modem Pay. We
            receive whether a payment succeeded and its amount; we never see or
            store card or mobile money credentials.
          </li>
          <li>
            <strong>Technical data:</strong> basic logs (such as IP address and
            error reports) needed to run and secure the service.
          </li>
        </ul>

        <h2 className="mk-h3">How we use it</h2>
        <ul>
          <li>To answer customer messages and keep the chat history for the shop.</li>
          <li>To create and track orders, bookings and payment links.</li>
          <li>To let shop staff read chats and reply themselves from the inbox.</li>
          <li>To run, secure and improve Ordify, and to bill shops for their plan.</li>
        </ul>
        <p>We do not sell personal information and do not use it for advertising.</p>

        <h2 className="mk-h3">Who we share it with</h2>
        <p>Only the service providers needed to run Ordify, under their own terms:</p>
        <ul>
          <li>
            <strong>Meta (WhatsApp Business Platform)</strong>, which carries the
            messages between customers and the shop.
          </li>
          <li>
            <strong>Anthropic</strong>, whose Claude AI model reads the
            conversation to write the assistant&rsquo;s replies.
          </li>
          <li>
            <strong>Modem Pay</strong>, which processes payments.
          </li>
          <li>
            <strong>Hosting providers</strong> (Render, Neon and Vercel) that
            store and serve our data and website.
          </li>
        </ul>
        <p>
          The shop you message can see your chat, orders and bookings with that
          shop. We may also disclose information when the law requires it.
        </p>

        <h2 className="mk-h3">How long we keep it</h2>
        <p>
          We keep chats, orders and bookings for as long as the shop uses Ordify
          so it has a record of its sales. When a shop closes its account, or
          when a valid deletion request is made, we delete the related data
          within 30 days, except records we must keep by law.
        </p>

        <h2 className="mk-h3">Your choices</h2>
        <ul>
          <li>
            <strong>Customers</strong> can stop the assistant at any time by not
            messaging the shop, and can ask the shop to see, correct or delete
            their information. The shop passes these requests to us and we act
            on them.
          </li>
          <li>
            <strong>Shop owners</strong> can edit their information in the
            dashboard and can ask us to delete their account and its data.
          </li>
        </ul>

        <h2 className="mk-h3">Security</h2>
        <p>
          Data is encrypted in transit, access is limited to the people who run
          Ordify, and webhook messages from Meta and Modem Pay are checked with
          signatures before we accept them.
        </p>

        <h2 className="mk-h3">Children</h2>
        <p>Ordify is meant for businesses and is not directed at children under 13.</p>

        <h2 className="mk-h3">Changes</h2>
        <p>
          We will update this page when our practices change and change the date
          at the top.
        </p>
      </main>
      <Footer />
    </div>
  );
}
