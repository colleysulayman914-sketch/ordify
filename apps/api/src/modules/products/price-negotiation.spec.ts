import {
  NEGOTIATION_TTL_MS,
  concessionStepCents,
  currentOutcome,
  effectiveUnitPrice,
  isNegotiable,
  respondToOffer,
  startState,
  type NegotiationState,
} from './price-negotiation';

// Listed at D1,000 with a last price of D700 → steps of D100.
const dress = { priceCents: 100000, minPriceCents: 70000 };

function haggle(offers: number[]) {
  let state: NegotiationState = startState(dress);
  return offers.map((offer) => {
    const { outcome, next } = respondToOffer(dress, state, offer);
    state = next;
    return outcome;
  });
}

describe('price negotiation rules', () => {
  it('knows which products are negotiable', () => {
    expect(isNegotiable(dress)).toBe(true);
    expect(isNegotiable({ priceCents: 100000, minPriceCents: null })).toBe(
      false,
    );
    expect(isNegotiable({ priceCents: 100000, minPriceCents: 100000 })).toBe(
      false,
    );
  });

  it('concedes in whole-dalasi steps over three rounds', () => {
    expect(concessionStepCents(dress)).toBe(10000);
    expect(concessionStepCents({ priceCents: 1000, minPriceCents: 900 })).toBe(
      100,
    );
  });

  it('comes down step by step and stops at the last price', () => {
    expect(haggle([50000, 50000, 50000, 50000])).toEqual([
      { kind: 'counter', counterPriceCents: 90000, final: false },
      { kind: 'counter', counterPriceCents: 80000, final: false },
      { kind: 'counter', counterPriceCents: 70000, final: true },
      { kind: 'counter', counterPriceCents: 70000, final: true },
    ]);
  });

  it('never goes below the last price, however low the offers', () => {
    const outcomes = haggle([1, 1, 1, 1, 1, 1, 1, 1]);
    for (const outcome of outcomes) {
      if (outcome.kind === 'counter') {
        expect(outcome.counterPriceCents).toBeGreaterThanOrEqual(70000);
      }
    }
  });

  it('accepts an offer that meets the next step', () => {
    // D920 against D1,000: at or above the first concession (D900).
    expect(haggle([92000])).toEqual([
      { kind: 'accepted', agreedPriceCents: 92000 },
    ]);
    // D850 is below it, so the shop counters at D900.
    expect(haggle([85000])).toEqual([
      { kind: 'counter', counterPriceCents: 90000, final: false },
    ]);
  });

  it('accepts the current counter when the customer agrees to it', () => {
    expect(haggle([50000, 90000])).toEqual([
      { kind: 'counter', counterPriceCents: 90000, final: false },
      { kind: 'accepted', agreedPriceCents: 90000 },
    ]);
  });

  it('never charges more than the asking price', () => {
    expect(haggle([120000])).toEqual([
      { kind: 'accepted', agreedPriceCents: 100000 },
    ]);
  });

  it('returns the fixed price for products without a last price', () => {
    const fixed = { priceCents: 45000, minPriceCents: null };
    expect(respondToOffer(fixed, startState(fixed), 30000).outcome).toEqual({
      kind: 'fixed',
      priceCents: 45000,
    });
  });

  it('replays the same answer from the saved state (retry-safe)', () => {
    let state = startState(dress);
    const first = respondToOffer(dress, state, 50000);
    state = first.next;
    expect(currentOutcome(dress, state)).toEqual(first.outcome);

    const deal = respondToOffer(dress, state, 90000);
    expect(currentOutcome(dress, deal.next)).toEqual(deal.outcome);
  });

  describe('effectiveUnitPrice', () => {
    const now = new Date('2026-11-22T12:00:00Z');
    const deal = (agreed: number | null, ageMs = 0) => ({
      agreedPriceCents: agreed,
      updatedAt: new Date(now.getTime() - ageMs),
    });

    it('uses a fresh agreed deal', () => {
      expect(effectiveUnitPrice(dress, deal(80000), now)).toBe(80000);
    });

    it('falls back to the first price without a deal', () => {
      expect(effectiveUnitPrice(dress, null, now)).toBe(100000);
      expect(effectiveUnitPrice(dress, deal(null), now)).toBe(100000);
    });

    it('ignores expired deals', () => {
      expect(
        effectiveUnitPrice(dress, deal(80000, NEGOTIATION_TTL_MS + 1), now),
      ).toBe(100000);
    });

    it('ignores deals the shop can no longer honour', () => {
      // Owner raised the last price above the deal, or made the price fixed.
      expect(
        effectiveUnitPrice(
          { priceCents: 100000, minPriceCents: 90000 },
          deal(80000),
          now,
        ),
      ).toBe(100000);
      expect(
        effectiveUnitPrice(
          { priceCents: 100000, minPriceCents: null },
          deal(80000),
          now,
        ),
      ).toBe(100000);
    });
  });
});
