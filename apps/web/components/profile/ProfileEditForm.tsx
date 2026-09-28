'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'react-toastify';
import { updateProfile } from '@/lib/actions/profile';
import type { UserMe } from '@/lib/types';

export function ProfileEditForm({
  user,
  onClose,
}: {
  user: Pick<UserMe, 'name' | 'email' | 'avatarUrl'>;
  onClose: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [preview, setPreview] = useState<string | null>(user.avatarUrl);

  function onSubmit(formData: FormData) {
    startTransition(async () => {
      const result = await updateProfile(formData);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success('Profile updated');
      if (result.user.avatarUrl !== null) {
        setPreview(result.user.avatarUrl);
      }
      router.refresh();
      onClose();
    });
  }

  return (
    <form action={onSubmit} className="admin-form-grid">
        <div>
          <label className="label" htmlFor="profile-name">
            Name
          </label>
          <input
            className="input input--readonly"
            id="profile-name"
            name="name"
            value={user.name ?? ''}
            readOnly
            autoComplete="name"
          />
        </div>
        <div>
          <label className="label" htmlFor="profile-email">
            Email
          </label>
          <input
            className="input input--readonly"
            id="profile-email"
            name="email"
            type="email"
            value={user.email}
            readOnly
            autoComplete="email"
          />
        </div>

        <div className="admin-form-grid__full profile-avatar-field">
          <label className="label" htmlFor="profile-avatar">
            Profile photo
          </label>
          <div className="profile-avatar-field__row">
            <div className="profile-avatar-field__preview" aria-hidden>
              {preview !== null && preview.length > 0 ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview} alt="" />
              ) : (
                <span>{(user.name ?? user.email).slice(0, 1).toUpperCase()}</span>
              )}
            </div>
            <input
              className="input"
              id="profile-avatar"
              name="avatar"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file === undefined) {
                  setPreview(user.avatarUrl);
                  return;
                }
                setPreview(URL.createObjectURL(file));
              }}
            />
          </div>
          <p className="admin-muted" style={{ margin: '8px 0 0' }}>
            JPG, PNG, or WebP up to 2MB.
          </p>
        </div>

        <div className="admin-form-grid__full">
          <p className="admin-muted" style={{ margin: 0 }}>
            Leave password fields blank to keep your current password.
          </p>
        </div>
        <div>
          <label className="label" htmlFor="profile-current-password">
            Current password
          </label>
          <input
            className="input"
            id="profile-current-password"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
          />
        </div>
        <div>
          <label className="label" htmlFor="profile-new-password">
            New password
          </label>
          <input
            className="input"
            id="profile-new-password"
            name="newPassword"
            type="password"
            minLength={8}
            autoComplete="new-password"
          />
        </div>
        <div className="admin-form-grid__full admin-modal__actions">
          <button
            type="button"
            className="btn-outline"
            onClick={onClose}
            disabled={pending}
          >
            Cancel
          </button>
          <button type="submit" className="products-toolbar__add" disabled={pending}>
            {pending ? 'Saving…' : 'Save changes'}
          </button>
        </div>
    </form>
  );
}
