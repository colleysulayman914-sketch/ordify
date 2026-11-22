import {
  signModemWebhook,
  verifyModemSignature,
  centsToDalasis,
  modemAmountMatches,
} from './modem.signature';

describe('modem.signature', () => {
  const secret = 'modem-secret';
  const body = Buffer.from('{"event":"charge.succeeded"}');

  it('verifies an HMAC-SHA512 signature', () => {
    const header = signModemWebhook(body, secret);
    expect(verifyModemSignature(body, header, secret)).toBe(true);
  });

  it('rejects a wrong signature', () => {
    expect(verifyModemSignature(body, 'ab'.repeat(64), secret)).toBe(false);
  });

  it('converts stored cents to dalasis and matches the webhook amount', () => {
    expect(centsToDalasis(99900)).toBe(999);
    expect(centsToDalasis(1198800)).toBe(11988);
    expect(modemAmountMatches(99900, 999, 'GMD', 'GMD')).toBe(true);
    expect(modemAmountMatches(2500, 25, 'GMD', 'GMD')).toBe(true);
    expect(modemAmountMatches(99900, 99900, 'GMD', 'GMD')).toBe(false);
    expect(modemAmountMatches(99900, 1, 'GMD', 'GMD')).toBe(false);
  });
});
