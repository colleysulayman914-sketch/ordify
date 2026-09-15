import { NextResponse } from 'next/server';
import { AUTH_COOKIE, getApiBase } from '@/lib/constants';
import { resolvePostAuthPath } from '@/lib/post-auth-redirect';

export async function POST(request: Request) {
  const body = (await request.json()) as {
    email: string;
    password: string;
    name: string;
  };
  const res = await fetch(`${getApiBase()}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) return NextResponse.json(data, { status: res.status });

  const accessToken = data.accessToken as string;
  const redirectTo = await resolvePostAuthPath(accessToken);

  const response = NextResponse.json({ ok: true, redirectTo });
  response.cookies.set(AUTH_COOKIE, accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
  return response;
}
