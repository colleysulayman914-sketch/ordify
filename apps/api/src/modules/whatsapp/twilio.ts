import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Shops connected through Twilio store their number as "twilio:+14155238886"
 * in `whatsappPhoneNumberId`, so every place that sends WhatsApp messages can
 * route by that id without knowing about Twilio.
 */
export const TWILIO_ID_PREFIX = 'twilio:';

export function isTwilioNumberId(phoneNumberId: string | null | undefined) {
  return phoneNumberId?.startsWith(TWILIO_ID_PREFIX) === true;
}

/** "+14155238886", "14155238886" or "whatsapp:+1 415..." → "+14155238886". */
export function toE164(number: string): string {
  return `+${number.replace(/\D/g, '')}`;
}

export function twilioNumberId(number: string): string {
  return `${TWILIO_ID_PREFIX}${toE164(number)}`;
}

/** The E.164 number inside a "twilio:+..." id. */
export function numberFromTwilioId(phoneNumberId: string): string {
  return phoneNumberId.slice(TWILIO_ID_PREFIX.length);
}

/**
 * Checks Twilio's `X-Twilio-Signature`: base64 HMAC-SHA1, keyed with the auth
 * token, of the full webhook URL followed by every POST parameter's name and
 * value, sorted by name.
 * https://www.twilio.com/docs/usage/security#validating-requests
 */
export function verifyTwilioSignature(input: {
  authToken: string;
  url: string;
  params: Record<string, unknown>;
  signature: string | undefined;
}): boolean {
  if (input.signature === undefined || input.signature.length === 0) {
    return false;
  }
  const data = Object.keys(input.params)
    .sort()
    .reduce((acc, key) => acc + key + paramValue(input.params[key]), input.url);
  const expected = createHmac('sha1', input.authToken)
    .update(Buffer.from(data, 'utf8'))
    .digest('base64');
  const provided = Buffer.from(input.signature);
  const computed = Buffer.from(expected);
  return (
    provided.length === computed.length && timingSafeEqual(provided, computed)
  );
}

function paramValue(value: unknown): string {
  if (Array.isArray(value)) return value.map(String).join('');
  return value === undefined || value === null ? '' : String(value);
}

/** The fields of a Twilio incoming WhatsApp message we use. */
export interface TwilioInboundParams {
  MessageSid?: string;
  From?: string;
  To?: string;
  Body?: string;
  ProfileName?: string;
  WaId?: string;
  NumMedia?: string;
  Latitude?: string;
  Longitude?: string;
  Address?: string;
  Label?: string;
}
