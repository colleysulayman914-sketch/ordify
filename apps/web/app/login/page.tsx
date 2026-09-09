import { Suspense } from 'react';
import { AuthForm } from '@/components/auth/AuthForm';
import { AuthShell } from '@/components/auth/AuthShell';

export default function LoginPage() {
  return (
    <AuthShell>
      <Suspense fallback={<div className="auth-card auth-card--loading">Loading…</div>}>
        <AuthForm mode="login" />
      </Suspense>
    </AuthShell>
  );
}
