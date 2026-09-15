import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="auth-page">
      <div className="auth-page__media" aria-hidden="true">
        <Image
          src="/auth-bg.jpg"
          alt=""
          fill
          priority
          sizes="100vw"
          className="auth-page__image"
        />
        <div className="auth-page__gradient" />
        <div className="auth-page__glow" />
      </div>

      <div className="auth-page__inner">
        {children}
        <p className="auth-page__back">
          <Link href="/">← Back to home</Link>
        </p>
      </div>
    </div>
  );
}
