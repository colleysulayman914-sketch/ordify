'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'react-toastify';
import { EyeIcon, EyeOffIcon } from '@/components/icons/EyeIcon';
import { Logo } from '@/components/marketing/Logo';
import { rememberPendingBusinessName } from '@/lib/pending-business';

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    const form = new FormData(e.currentTarget);
    const payload =
      mode === 'login'
        ? { email: String(form.get('email')), password: String(form.get('password')) }
        : { email: String(form.get('email')), password: String(form.get('password')), name: String(form.get('name')) };

    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        let message = 'Something went wrong';
        try {
          const data = (await res.json()) as { message?: string | string[] };
          message = Array.isArray(data.message)
            ? data.message.join(', ')
            : (data.message ?? message);
        } catch {
          /* keep fallback */
        }
        toast.error(message);
        return;
      }

      if (mode === 'register') {
        // The account belongs to the person; the shop is created on the next
        // screen, which picks this name up.
        rememberPendingBusinessName(String(form.get('businessName') ?? ''));
      }
      toast.success(mode === 'login' ? 'Signed in successfully' : 'Account created successfully');
      const data = (await res.json().catch(() => null)) as {
        redirectTo?: string;
      } | null;
      const next = searchParams.get('next');
      router.push(
        next !== null && next.length > 0
          ? next
          : (data?.redirectTo ?? '/businesses'),
      );
      router.refresh();
    } catch {
      toast.error('Unable to reach the server. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-card">
      <Logo size="auth" className="auth-card__logo" />
      {mode === 'register' && <span className="badge">Get started</span>}
      <h1 className="auth-card__title">{mode === 'login' ? 'Sign in' : 'Create account'}</h1>
      <p className="auth-card__subtitle">{mode === 'login' ? 'Access your business dashboard.' : 'Start selling on WhatsApp today.'}</p>
      <form className="auth-form" onSubmit={(e) => void onSubmit(e)}>
        {mode === 'register' && (
          <>
            <div className="auth-field">
              <label className="label" htmlFor="businessName">Business name</label>
              <input
                className="input"
                id="businessName"
                name="businessName"
                required
                minLength={2}
                autoComplete="organization"
                placeholder="e.g. Fatou's Fresh Market"
              />
            </div>
            <div className="auth-field">
              <label className="label" htmlFor="name">Your name</label>
              <input className="input" id="name" name="name" required autoComplete="name" />
            </div>
          </>
        )}
        <div className="auth-field">
          <label className="label" htmlFor="email">Email</label>
          <input className="input" id="email" name="email" type="email" required autoComplete="email" />
        </div>
        <div className="auth-field">
          <label className="label" htmlFor="password">Password</label>
          <div className="auth-password">
            <input
              className="input auth-password__input"
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              minLength={8}
              required
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            />
            <button
              type="button"
              className="auth-password__toggle"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
            >
              {showPassword ? <EyeOffIcon /> : <EyeIcon />}
            </button>
          </div>
        </div>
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
