'use client';

/**
 * Carries the business name typed at sign-up over to the "create business"
 * screen. Session storage only: it is a convenience, so every access is
 * guarded and the form still works when storage is blocked.
 */
const KEY = 'ordify.pendingBusinessName';

export function rememberPendingBusinessName(name: string): void {
  const trimmed = name.trim();
  if (trimmed.length === 0) return;
  try {
    window.sessionStorage.setItem(KEY, trimmed);
  } catch {
    /* storage unavailable */
  }
}

export function readPendingBusinessName(): string {
  try {
    return window.sessionStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

export function clearPendingBusinessName(): void {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    /* storage unavailable */
  }
}

/** "Fatou's Fresh Market" -> "fatous-fresh-market". */
export function slugify(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
}
