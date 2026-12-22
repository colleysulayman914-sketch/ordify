import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Per-payment callbacks (callback_url) are signed with sha256(secret key) as
 * lowercase hex, instead of the account webhook secret.
 */
export function callbackSigningKey(secretKey: string): string {
  return createHash('sha256').update(secretKey).digest('hex');
}

/** HMAC-SHA512 hex of the raw body, compared with `x-modem-signature`. */
export function verifyModemSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  webhookSecret: string,
): boolean {
  if (signatureHeader === undefined || signatureHeader.trim().length === 0) {
    return false;
  }

  const calculated = createHmac('sha512', webhookSecret)
    .update(rawBody)
    .digest('hex');
  const calculatedBuf = Buffer.from(calculated, 'utf8');
  const provided = Buffer.from(signatureHeader.trim(), 'utf8');
  if (provided.length !== calculatedBuf.length) {
    return false;
  }
  return timingSafeEqual(provided, calculatedBuf);
}

/** Build an `x-modem-signature` header for tests. */
export function signModemWebhook(
  rawBody: Buffer | string,
  webhookSecret: string,
): string {
  const body = typeof rawBody === 'string' ? rawBody : rawBody;
  return createHmac('sha512', webhookSecret).update(body).digest('hex');
}

/** Modem Pay charges whole dalasis. 99900 stored cents is 999 GMD. */
export function centsToDalasis(cents: number): number {
  return cents / 100;
}

/**
 * Webhook `amount` is dalasis. It matches stored cents only after ×100.
 * A mismatch must not mark a payment paid.
 */
export function modemAmountMatches(
  amountCents: number,
  amount: number | string | undefined,
  currency: string | undefined,
  expectedCurrency: string,
): boolean {
  if (amount === undefined || currency === undefined || currency.length === 0) {
    return false;
  }
  if (currency.toUpperCase() !== expectedCurrency.toUpperCase()) {
    return false;
  }
  const dalasis = typeof amount === 'number' ? amount : Number(amount);
  if (!Number.isFinite(dalasis)) {
    return false;
  }
  return Math.round(dalasis * 100) === amountCents;
}
