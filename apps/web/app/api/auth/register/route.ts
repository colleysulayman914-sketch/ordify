import { NextResponse } from 'next/server';
import { AUTH_COOKIE, getApiBase } from '@/lib/constants';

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

  const response = NextResponse.json({ ok: true });
  response.cookies.set(AUTH_COOKIE, data.accessToken as string, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
  return response;
}
