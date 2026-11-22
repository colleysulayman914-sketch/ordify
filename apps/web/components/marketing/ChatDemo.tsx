'use client';

import { useEffect, useState } from 'react';

type Message =
  | { from: 'customer' | 'shop'; text: string }
  | { from: 'event'; text: string };

/**
 * A real Ordify exchange: product question, bargaining that follows the
 * actual rules (first price D1,000, hidden last price D700, steps of D100,
 * so an offer of D850 is accepted once the counter is D900), then payment.
 */
const MESSAGES: Message[] = [
  { from: 'customer', text: 'Salaam! Do you have the blue ankara dress in medium?' },
  { from: 'shop', text: 'Yes, we have 3 left. Blue ankara dress, size M: D1,000.' },
  { from: 'customer', text: 'Can you do D700?' },
  { from: 'shop', text: 'I can do D900 for you.' },
  { from: 'customer', text: 'D850 and I take it today.' },
  { from: 'shop', text: 'Deal, D850 🤝 Shall I deliver it to you?' },
  { from: 'customer', text: 'Yes please, to Kololi.' },
  {
    from: 'shop',
    text: 'Your order is ready. Total D850. Tap the link to pay with Wave or card.',
  },
  { from: 'event', text: 'Payment received, D850' },
];

const STEP_MS = 1150;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function ChatDemo() {
  // Server render shows the whole conversation; the client replays it once.
  const [shown, setShown] = useState(MESSAGES.length);
  const [run, setRun] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion()) {
      setShown(MESSAGES.length);
      return;
    }
    setShown(1);
    const timers = MESSAGES.slice(1).map((_, i) =>
      window.setTimeout(() => setShown(i + 2), STEP_MS * (i + 1)),
    );
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [run]);

  const next = MESSAGES[shown];
  const typing = next !== undefined && next.from === 'shop';
  const done = shown >= MESSAGES.length;

  return (
    <figure className="chat-demo" aria-label="Example WhatsApp conversation with an Ordify shop">
      <div className="chat-demo__bar">
        <span className="chat-demo__avatar" aria-hidden="true">
          A
        </span>
        <span className="chat-demo__who">
          <span className="chat-demo__name">Awa&apos;s Fabrics</span>
          <span className="chat-demo__status">
            {typing ? 'typing…' : 'replies in seconds'}
          </span>
        </span>
      </div>

      <ol className="chat-demo__thread">
        {MESSAGES.map((message, i) => (
          <li
            key={message.text}
            className={`chat-msg chat-msg--${message.from}`}
            data-visible={i < shown ? 'true' : 'false'}
          >
            {message.from === 'event' ? (
              <span className="chat-msg__event">{message.text}</span>
            ) : (
              <span className="chat-msg__bubble">{message.text}</span>
            )}
          </li>
        ))}
      </ol>

      <figcaption className="chat-demo__foot">
        <span>
          {done
            ? 'Order paid, stock updated, shop notified.'
            : 'Ordify is replying for the shop.'}
        </span>
        {done ? (
          <button
            type="button"
            className="chat-demo__replay"
            onClick={() => setRun((r) => r + 1)}
          >
            Play again
          </button>
        ) : null}
      </figcaption>
    </figure>
  );
}
