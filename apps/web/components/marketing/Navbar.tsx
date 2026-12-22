'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowIcon } from '@/components/marketing/ArrowIcon';
import { Logo } from '@/components/marketing/Logo';

const navLinks = [
  { href: '#what-it-does', label: 'What it does' },
  { href: '#setup', label: 'Setup' },
  { href: '#pricing', label: 'Pricing' },
];

export function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);
  // Turns solid with a soft shadow once the page scrolls under it.
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [menuOpen]);

  const close = () => setMenuOpen(false);

  return (
    <header className="mk-nav" data-scrolled={scrolled || menuOpen ? 'true' : 'false'}>
      <div className="mk-wrap mk-nav__row">
        <Logo />
        <nav className="mk-nav__links" aria-label="Main">
          {navLinks.map((link) => (
            <a key={link.href} href={link.href} className="mk-nav__link">
              {link.label}
            </a>
          ))}
        </nav>
        <div className="mk-nav__actions">
          <Link href="/login" className="btn-outline btn-pill">
            Sign in
          </Link>
          <Link href="/register" className="btn-ink btn-pill">
            Start free trial
            <ArrowIcon />
          </Link>
        </div>
        <button
          type="button"
          className="mk-nav__toggle"
          aria-expanded={menuOpen}
          aria-controls="mobile-menu"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span />
          <span />
        </button>
      </div>

      <div
        id="mobile-menu"
        className="mk-menu"
        data-open={menuOpen ? 'true' : 'false'}
        hidden={!menuOpen}
      >
        <nav className="mk-menu__links" aria-label="Mobile">
          {navLinks.map((link) => (
            <a key={link.href} href={link.href} className="mk-menu__link" onClick={close}>
              {link.label}
            </a>
          ))}
        </nav>
        <div className="mk-menu__actions">
          <Link
            href="/register"
            className="btn-primary btn-pill btn-block"
            onClick={close}
          >
            Start free trial
            <ArrowIcon />
          </Link>
          <Link href="/login" className="btn-outline btn-pill btn-block" onClick={close}>
            Sign in
          </Link>
        </div>
      </div>
    </header>
  );
}
