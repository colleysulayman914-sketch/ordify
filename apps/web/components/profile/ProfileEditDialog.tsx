'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef } from 'react';
import { ProfileEditForm } from '@/components/profile/ProfileEditForm';
import type { UserMe } from '@/lib/types';

export type ProfileUser = Pick<UserMe, 'name' | 'email' | 'avatarUrl'>;

export function ProfileEditDialog({
  user,
  open,
  onClose,
}: {
  user: ProfileUser;
  open: boolean;
  onClose: () => void;
}) {
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="admin-modal" role="presentation">
      <button
        type="button"
        className="admin-modal__backdrop"
        aria-label="Close dialog"
        onClick={onClose}
      />
      <div
        className="admin-modal__dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="admin-modal__head">
          <h2 id={titleId} className="admin-modal__title">
            Edit profile
          </h2>
          <button
            type="button"
            className="admin-modal__close"
            aria-label="Close"
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <div className="admin-modal__body">
          <ProfileEditForm user={user} onClose={onClose} />
        </div>
      </div>
    </div>
  );
}

export function ProfileRouteModal({ user }: { user: UserMe }) {
  const router = useRouter();
  return (
    <div className="admin-shell" style={{ minHeight: '100vh' }}>
      <ProfileEditDialog
        user={user}
        open
        onClose={() => router.push('/businesses')}
      />
    </div>
  );
}
