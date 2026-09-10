'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Logo } from '@/components/marketing/Logo';

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const form = new FormData(e.currentTarget);
    const payload =
      mode === 'login'
        ? { email: String(form.get('email')), password: String(form.get('password')) }
        : { email: String(form.get('email')), password: String(form.get('password')), name: String(form.get('name')) };

    const res = await fetch(`/api/auth/${mode}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    setLoading(false);
    if (!res.ok) {
      const data = (await res.json()) as { message?: string | string[] };
      setError(Array.isArray(data.message) ? data.message.join(', ') : (data.message ?? 'Something went wrong'));
      return;
    }
    router.push(searchParams.get('next') ?? '/businesses');
    router.refresh();
  }

  return (
    <div className="auth-card">
      <Logo size="auth" className="auth-card__logo" />
      {mode === 'register' && <span className="badge">Get started</span>}
      <h1 className="auth-card__title">{mode === 'login' ? 'Sign in' : 'Create account'}</h1>
      <p className="auth-card__subtitle">{mode === 'login' ? 'Access your business dashboard.' : 'Start selling on WhatsApp today.'}</p>
      <form className="auth-form" onSubmit={(e) => void onSubmit(e)}>
        {mode === 'register' && (
          <div className="auth-field">
            <label className="label" htmlFor="name">Name</label>
            <input className="input" id="name" name="name" required autoComplete="name" />
          </div>
        )}
        <div className="auth-field">
          <label className="label" htmlFor="email">Email</label>
          <input className="input" id="email" name="email" type="email" required autoComplete="email" />
        </div>
        <div className="auth-field">
          <label className="label" htmlFor="password">Password</label>
          <input className="input" id="password" name="password" type="password" minLength={8} required autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
        </div>
        {error && <p className="auth-error">{error}</p>}
        <button type="submit" className="btn-primary btn-block" disabled={loading}>
          {loading ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Register'}
        </button>
      </form>
      <p className="auth-card__footer">
        {mode === 'login' ? (<>No account? <Link href="/register">Register</Link></>) : (<>Already have an account? <Link href="/login">Sign in</Link></>)}
      </p>
    </div>
  );
}
