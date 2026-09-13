import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Verify Wave `Wave-Signature` header against the raw request body.
 * Header format: `t=<unix>,v1=<hex>` (may include multiple v1= during rotation).
 * Signed payload is `timestamp + rawBody` (HMAC-SHA256 hex).
 */
export function verifyWaveSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  webhookSecret: string,
  options?: { maxAgeSeconds?: number; nowSeconds?: number },
): boolean {
  if (signatureHeader === undefined || signatureHeader.length === 0) {
    return false;
  }

  const parts = signatureHeader.split(',');
  const timestampPart = parts.find((part) => part.startsWith('t='));
  const timestamp = timestampPart?.slice(2);
  const signatures = parts
    .filter((part) => part.startsWith('v1='))
    .map((part) => part.slice(3))
    .filter((value) => value.length > 0);

  if (
    timestamp === undefined ||
    timestamp.length === 0 ||
    signatures.length === 0
  ) {
    return false;
  }

  const maxAgeSeconds = options?.maxAgeSeconds ?? 5 * 60;
  const nowSeconds = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowSeconds - ts) > maxAgeSeconds) {
    return false;
  }

  const payload = timestamp + rawBody.toString('utf8');
  const calculated = createHmac('sha256', webhookSecret)
    .update(payload)
    .digest('hex');
  const calculatedBuf = Buffer.from(calculated, 'utf8');

  return signatures.some((signature) => {
    const provided = Buffer.from(signature, 'utf8');
    if (provided.length !== calculatedBuf.length) {
      return false;
    }
    return timingSafeEqual(provided, calculatedBuf);
  });
}

/** Build a Wave-Signature header for tests. */
export function signWaveWebhook(
  rawBody: Buffer | string,
  webhookSecret: string,
  timestampSeconds = Math.floor(Date.now() / 1000),
): string {
  const body = typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8');
  const payload = String(timestampSeconds) + body;
  const v1 = createHmac('sha256', webhookSecret).update(payload).digest('hex');
  return `t=${String(timestampSeconds)},v1=${v1}`;
}

/** Convert internal cents to Wave amount string. */
export function formatWaveAmount(cents: number, currency: string): string {
  const zeroDecimal = new Set(['XOF', 'XAF', 'JPY', 'KRW']);
  if (zeroDecimal.has(currency.toUpperCase())) {
    return String(Math.round(cents / 100));
  }
  return (cents / 100).toFixed(2);
}

/** Parse Wave amount string back to cents for comparison. */
export function parseWaveAmountToCents(
  amount: string,
  currency: string,
): number {
  const zeroDecimal = new Set(['XOF', 'XAF', 'JPY', 'KRW']);
  if (zeroDecimal.has(currency.toUpperCase())) {
    return Math.round(Number(amount) * 100);
  }
  return Math.round(Number(amount) * 100);
}

/** Digits-only phone → E.164-ish (+ prefix) when possible. */
export function toE164Mobile(phone: string): string | undefined {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 8) {
    return undefined;
  }
  return `+${digits}`;
}
