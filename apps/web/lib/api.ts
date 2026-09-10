import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AUTH_COOKIE, getApiBase } from './constants';
import type { ApiErrorBody } from './types';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: ApiErrorBody,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function parseMessage(body: ApiErrorBody | undefined, status: number): string {
  if (body?.message === undefined) return `Request failed (${status})`;
  if (Array.isArray(body.message)) return body.message.join(', ');
  if (typeof body.message === 'string') return body.message;
  return `Request failed (${status})`;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const store = await cookies();
  const token = store.get(AUTH_COOKIE)?.value;
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }
  if (token !== undefined) headers.set('Authorization', `Bearer ${token}`);

  const res = await fetch(`${getApiBase()}${path}`, {
    ...options,
    headers,
    cache: 'no-store',
  });

  if (res.status === 204) return undefined as T;

  const text = await res.text();
  const body =
    text.length > 0 ? (JSON.parse(text) as ApiErrorBody & T) : undefined;

  if (!res.ok) {
    if (res.status === 401) redirect('/login');
    throw new ApiError(parseMessage(body, res.status), res.status, body);
  }

  return body as T;
}
