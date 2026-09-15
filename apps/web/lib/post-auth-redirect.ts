import { getApiBase } from '@/lib/constants';
import type { Business } from '@/lib/types';

/** Resolve where an authenticated user should land after login/register. */
export async function resolvePostAuthPath(
  accessToken: string,
): Promise<string> {
  try {
    const res = await fetch(`${getApiBase()}/businesses`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    });
    if (!res.ok) return '/businesses/new';
    const businesses = (await res.json()) as Business[];
    if (!Array.isArray(businesses) || businesses.length === 0) {
      return '/businesses/new';
    }
    return `/businesses/${businesses[0].id}`;
  } catch {
    return '/businesses/new';
  }
}
