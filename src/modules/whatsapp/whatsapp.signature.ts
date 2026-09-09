import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Verify Meta `X-Hub-Signature-256` header against the raw request body.
 * Header format: `sha256=<hex>`.
 */
export function verifyWhatsAppSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  appSecret: string,
): boolean {
  if (signatureHeader === undefined || signatureHeader.length === 0) {
    return false;
  }

  const expected =
    'sha256=' + createHmac('sha256', appSecret).update(rawBody).digest('hex');

  const provided = Buffer.from(signatureHeader);
  const computed = Buffer.from(expected);
  if (provided.length !== computed.length) {
    return false;
  }

  return timingSafeEqual(provided, computed);
}

/** Normalize Meta WA id / phone to digits (optional leading + kept off). */
export function normalizeWhatsAppPhone(value: string): string {
  return value.replace(/\D/g, '');
}
