import {
  formatWaveAmount,
  parseWaveAmountToCents,
  signWaveWebhook,
  verifyWaveSignature,
} from './wave.signature';

describe('wave.signature', () => {
  const secret = 'ci-wave-webhook-secret-for-tests!!';
  const body = Buffer.from(
    JSON.stringify({
      id: 'evt_test',
      type: 'checkout.session.completed',
      data: { id: 'cos-1' },
    }),
  );

  it('verifies a valid Wave-Signature', () => {
    const header = signWaveWebhook(body, secret, 1_700_000_000);
    expect(
      verifyWaveSignature(body, header, secret, {
        nowSeconds: 1_700_000_000,
      }),
    ).toBe(true);
  });

  it('rejects a bad signature', () => {
    expect(
      verifyWaveSignature(body, 't=1700000000,v1=deadbeef', secret, {
        nowSeconds: 1_700_000_000,
      }),
    ).toBe(false);
  });

  it('rejects stale timestamps', () => {
    const header = signWaveWebhook(body, secret, 1_700_000_000);
    expect(
      verifyWaveSignature(body, header, secret, {
        nowSeconds: 1_700_000_000 + 600,
        maxAgeSeconds: 300,
      }),
    ).toBe(false);
  });

  it('formats and parses amounts for GMD', () => {
    expect(formatWaveAmount(1500, 'GMD')).toBe('15.00');
    expect(parseWaveAmountToCents('15.00', 'GMD')).toBe(1500);
  });

  it('formats zero-decimal currencies as whole units', () => {
    expect(formatWaveAmount(100_000, 'XOF')).toBe('1000');
    expect(parseWaveAmountToCents('1000', 'XOF')).toBe(100_000);
  });
});
