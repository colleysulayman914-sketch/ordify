import { timingSafeEqual } from 'node:crypto';

/**
 * Shops connected through Vonage store their number as "vonage:+14157386102"
 * in `whatsappPhoneNumberId` (see twilio.ts for the same idea).
 */
export const VONAGE_ID_PREFIX = 'vonage:';

export function isVonageNumberId(phoneNumberId: string | null | undefined) {
  return phoneNumberId?.startsWith(VONAGE_ID_PREFIX) === true;
}

export function vonageNumberId(number: string): string {
  return `${VONAGE_ID_PREFIX}+${number.replace(/\D/g, '')}`;
}

/** Vonage wants E.164 digits without "+" or "00". */
export function vonageDigits(number: string): string {
  return number.replace(/\D/g, '');
}

/** Constant-time check of the ?token= on our webhook URL. */
export function vonageTokenMatches(
  expected: string | undefined,
  provided: unknown,
): boolean {
  if (expected === undefined || expected.length === 0) return false;
  if (typeof provided !== 'string' || provided.length === 0) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The fields of a Vonage inbound WhatsApp message we use. */
export interface VonageInboundMessage {
  channel?: string;
  message_uuid?: string;
  to?: string;
  from?: string;
  message_type?: string;
  text?: string;
  profile?: { name?: string };
  location?: {
    lat?: number | string;
    long?: number | string;
    latitude?: number | string;
    longitude?: number | string;
    name?: string;
    address?: string;
  };
}
