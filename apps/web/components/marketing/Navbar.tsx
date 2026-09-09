'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Logo } from '@/components/marketing/Logo';

const navLinks = [
  { href: '#features', label: 'Features' },
  { href: '#how-it-works', label: 'How it works' },
  { href: '#pricing', label: 'Pricing' },
];

export function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [menuOpen]);

  function closeMenu() {
    setMenuOpen(false);
  }

  return (
    <header className="header-float">
      <div className="header-pill">
        <Logo />
        <nav className="header-nav-desktop" aria-label="Main">
          {navLinks.map((link) => (
            <a key={link.href} href={link.href} className="header-nav-link">
              {link.label}
            </a>
          ))}
        </nav>
        <div className="header-actions-desktop">
          <Button href="/register" variant="outline">
            Get started
          </Button>
          <Button href="/login">Sign in</Button>
        </div>
        <button
          type="button"
          className="menu-toggle"
          aria-expanded={menuOpen}
          aria-controls="mobile-menu"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span className={`menu-toggle__bar${menuOpen ? ' menu-toggle__bar--open' : ''}`} />
          <span className={`menu-toggle__bar${menuOpen ? ' menu-toggle__bar--open' : ''}`} />
          <span className={`menu-toggle__bar${menuOpen ? ' menu-toggle__bar--open' : ''}`} />
        </button>
      </div>

      <div
        id="mobile-menu"
        className={`mobile-menu${menuOpen ? ' mobile-menu--open' : ''}`}
        aria-hidden={!menuOpen}
      >
        <nav className="mobile-menu__nav" aria-label="Mobile">
          {navLinks.map((link) => (
            <a key={link.href} href={link.href} className="mobile-menu__link" onClick={closeMenu}>
              {link.label}
            </a>
          ))}
        </nav>
        <div className="mobile-menu__actions">
          <Button href="/register" className="btn-block" onClick={closeMenu}>
            Get started
          </Button>
          <Button href="/login" variant="outline" className="btn-block" onClick={closeMenu}>
            Sign in
          </Button>
        </div>
      </div>
      {menuOpen && (
        <button
          type="button"
          className="mobile-menu__backdrop"
          aria-label="Close menu"
          onClick={closeMenu}
        />
      )}
    </header>
  );
}
