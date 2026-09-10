'use client';

import { useRouter } from 'next/navigation';

export function DashboardHeader({ userName }: { userName: string }) {
  const router = useRouter();

  return (
    <header className="dashboard-header">
      <p className="dashboard-header__user">
        <span className="dashboard-header__label">Signed in as</span>{' '}
        <span className="dashboard-header__name">{userName}</span>
      </p>
      <button
        type="button"
        className="dashboard-header__logout"
        onClick={() =>
          void fetch('/api/auth/logout', { method: 'POST' }).then(() => {
            router.push('/login');
            router.refresh();
          })
        }
      >
        Sign out
      </button>
    </header>
  );
}
