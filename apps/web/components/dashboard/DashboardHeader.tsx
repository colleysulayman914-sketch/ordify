'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useTransition } from 'react';
import {
  ProfileEditDialog,
  type ProfileUser,
} from '@/components/profile/ProfileEditDialog';

export function DashboardHeader({
  user,
  onMenuClick,
}: {
  user: ProfileUser;
  onMenuClick?: () => void;
}) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const userName = user.name ?? user.email;
  const [pending, startTransition] = useTransition();
  const menuRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => {
    function onDocClick(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    if (!logoutOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setLogoutOpen(false);
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [logoutOpen]);

  function confirmLogout() {
    startTransition(async () => {
      await fetch('/api/auth/logout', { method: 'POST' });
      setLogoutOpen(false);
      router.push('/login');
      router.refresh();
    });
  }

  return (
    <>
      <header className="admin-topbar">
        <div className="admin-topbar__left">
          {onMenuClick !== undefined && (
            <button
              type="button"
              className="admin-topbar__menu"
              aria-label="Toggle navigation"
              onClick={onMenuClick}
            >
              <span />
              <span />
              <span />
            </button>
          )}
          <form className="admin-topbar__search" onSubmit={(e) => e.preventDefault()}>
            <input type="search" placeholder="Search Something..." aria-label="Search" />
            <button type="submit" aria-label="Search">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
              </svg>
            </button>
          </form>
        </div>

        <div className="admin-topbar__right">
          <button type="button" className="admin-topbar__icon-btn" aria-label="Notifications">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
              <path d="M15 17h5l-1.4-1.4A2 2 0 0118 14.2V11a6 6 0 10-12 0v3.2c0 .5-.2 1-.6 1.4L4 17h5" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M9.5 17a2.5 2.5 0 005 0" strokeLinecap="round" />
            </svg>
            <span className="admin-topbar__badge">7</span>
          </button>
          <button type="button" className="admin-topbar__icon-btn" aria-label="Messages">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
              <path d="M4 6h16v12H4z" strokeLinejoin="round" />
              <path d="M4 7l8 6 8-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="admin-topbar__badge">4</span>
          </button>

          <div className="admin-topbar__user" ref={menuRef}>
            <button
              type="button"
              className="admin-topbar__user-btn"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              onClick={() => setMenuOpen((open) => !open)}
            >
              <span className="admin-topbar__avatar" aria-hidden>
                {user.avatarUrl !== null && user.avatarUrl.length > 0 ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={user.avatarUrl} alt="" />
                ) : (
                  userName.slice(0, 1).toUpperCase()
                )}
              </span>
              <span className="admin-topbar__user-name">{userName}</span>
              <svg className="admin-topbar__chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            {menuOpen && (
              <div className="admin-topbar__dropdown" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setProfileOpen(true);
                  }}
                >
                  Edit Profile
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setLogoutOpen(true);
                  }}
                >
                  Logout
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <ProfileEditDialog
        user={user}
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
      />

      {logoutOpen && (
        <div className="admin-modal" role="presentation">
          <button
            type="button"
            className="admin-modal__backdrop"
            aria-label="Close dialog"
            onClick={() => setLogoutOpen(false)}
            disabled={pending}
          />
          <div
            className="admin-modal__dialog admin-modal__dialog--sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
          >
            <div className="admin-modal__head">
              <h2 id={titleId} className="admin-modal__title">
                Confirm logout
              </h2>
              <button
                type="button"
                className="admin-modal__close"
                aria-label="Close"
                onClick={() => setLogoutOpen(false)}
                disabled={pending}
              >
                ×
              </button>
            </div>
            <div className="admin-modal__body">
              <p className="admin-muted" style={{ margin: 0 }}>
                Are you sure you want to log out of your account?
              </p>
              <div className="admin-modal__actions">
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => setLogoutOpen(false)}
                  disabled={pending}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="products-toolbar__add"
                  onClick={confirmLogout}
                  disabled={pending}
                >
                  {pending ? 'Logging out…' : 'Logout'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
