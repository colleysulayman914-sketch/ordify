'use client';

import { useEffect } from 'react';

/**
 * Marks every [data-reveal] element with data-revealed="true" the first time
 * it scrolls into view, which starts its fade-up (and any Scribble inside).
 * Content stays visible without JavaScript: the hidden starting state only
 * applies once <html> has the "js-reveal" class this adds.
 */
export function RevealObserver() {
  useEffect(() => {
    const root = document.documentElement;
    const items = Array.from(
      document.querySelectorAll<HTMLElement>('[data-reveal]'),
    );
    if (
      !('IntersectionObserver' in window) ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      items.forEach((el) => (el.dataset.revealed = 'true'));
      return;
    }

    root.classList.add('js-reveal');
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          (entry.target as HTMLElement).dataset.revealed = 'true';
          observer.unobserve(entry.target);
        }
      },
      { rootMargin: '0px 0px -12% 0px', threshold: 0.12 },
    );
    items.forEach((el) => observer.observe(el));
    return () => {
      observer.disconnect();
      root.classList.remove('js-reveal');
    };
  }, []);

  return null;
}
