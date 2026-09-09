export const AUTH_COOKIE = 'commerce_access_token';
export const BRAND_NAME = 'Ordify';
export const LOGO_SRC = '/ordify.png';

export function getApiBase(): string {
  return process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/v1';
}
