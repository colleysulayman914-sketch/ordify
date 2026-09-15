import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { AUTH_COOKIE } from './lib/constants';

export function middleware(request: NextRequest) {
  const token = request.cookies.get(AUTH_COOKIE)?.value;
  const { pathname } = request.nextUrl;

  if (
    (pathname.startsWith('/businesses') || pathname.startsWith('/profile')) &&
    token === undefined
  ) {
    const login = new URL('/login', request.url);
    login.searchParams.set('next', pathname);
    return NextResponse.redirect(login);
  }

  if (
    (pathname === '/login' || pathname === '/register') &&
    token !== undefined
  ) {
    return NextResponse.redirect(new URL('/businesses', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/businesses/:path*', '/profile', '/login', '/register'],
};
