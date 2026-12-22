'use client';

import { useEffect, useState } from 'react';
import { Scribble } from '@/components/marketing/Scribble';

const STEP_MS = 2600;

/**
 * Cycles through short phrases with a slide-up. Screen readers get all of
 * them once (visually hidden) instead of a changing live region. With
 * `underline`, each phrase gets its own drawn underline as it slides in.
 */
export function RotatingWords({
  words,
  underline = false,
}: {
  words: string[];
  underline?: boolean;
}) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(
      () => setIndex((i) => (i + 1) % words.length),
      STEP_MS,
    );
    return () => window.clearInterval(timer);
  }, [words.length]);

  // The longest phrase sizes the box, so the layout never jumps.
  const longest = words.reduce((a, b) => (b.length > a.length ? b : a), '');

  return (
    <span className="rotator">
      <span className="visually-hidden">{words.join(', ')}</span>
      <span className="rotator__sizer" aria-hidden="true">
        {longest}
      </span>
      {words.map((word, i) => (
        <span
          key={word}
          className="rotator__word"
          aria-hidden="true"
          data-state={
            i === index
              ? 'in'
              : i === (index - 1 + words.length) % words.length
                ? 'out'
                : 'idle'
          }
        >
          {underline ? <Scribble>{word}</Scribble> : word}
        </span>
      ))}
    </span>
  );
}
