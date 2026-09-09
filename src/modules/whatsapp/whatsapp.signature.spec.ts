import { createHmac } from 'node:crypto';
import {
  normalizeWhatsAppPhone,
  verifyWhatsAppSignature,
} from './whatsapp.signature';

describe('whatsapp.signature', () => {
  const secret = 'test-app-secret';

  it('accepts a valid X-Hub-Signature-256', () => {
    const rawBody = Buffer.from('{"object":"whatsapp_business_account"}');
    const signature =
      'sha256=' + createHmac('sha256', secret).update(rawBody).digest('hex');

    expect(verifyWhatsAppSignature(rawBody, signature, secret)).toBe(true);
  });

  it('rejects a missing or wrong signature', () => {
    const rawBody = Buffer.from('{"object":"whatsapp_business_account"}');

    expect(verifyWhatsAppSignature(rawBody, undefined, secret)).toBe(false);
    expect(verifyWhatsAppSignature(rawBody, 'sha256=deadbeef', secret)).toBe(
      false,
    );
  });

  it('normalizes WhatsApp phone ids to digits', () => {
    expect(normalizeWhatsAppPhone('+220 123-4567')).toBe('2201234567');
    expect(normalizeWhatsAppPhone('2201234567')).toBe('2201234567');
  });
});
