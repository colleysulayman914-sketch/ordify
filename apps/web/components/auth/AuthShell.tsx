import Link from 'next/link';
import type { ReactNode } from 'react';

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="auth-page">
      <div className="auth-page__inner">
        {children}
        <p className="auth-page__back"><Link href="/">← Back to home</Link></p>
      </div>
    </div>
  );
}
