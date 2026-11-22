/**
 * Pure bargaining rules. The AI only relays offers; these rules decide every
 * counter-offer, so the shop's last price can never be undercut or leaked.
 */

/** Steps from the first price down to the last price. */
export const NEGOTIATION_STEPS = 3;
/** An agreed or in-progress deal is honoured for this long. */
export const NEGOTIATION_TTL_MS = 24 * 60 * 60 * 1000;

export interface NegotiablePrice {
  /** First price, per unit, in bututs. */
  priceCents: number;
  /** Last price, per unit, in bututs. Null means a fixed price. */
  minPriceCents: number | null;
}

export interface NegotiationState {
  askingPriceCents: number;
  agreedPriceCents: number | null;
  rounds: number;
}

export type NegotiationOutcome =
  | { kind: 'fixed'; priceCents: number }
  | { kind: 'accepted'; agreedPriceCents: number }
  | { kind: 'counter'; counterPriceCents: number; final: boolean };

export function isNegotiable(product: NegotiablePrice): boolean {
  return (
    product.minPriceCents !== null && product.minPriceCents < product.priceCents
  );
}

/** Size of each concession, rounded up to whole dalasis (100 bututs). */
export function concessionStepCents(product: NegotiablePrice): number {
  const floor = product.minPriceCents ?? product.priceCents;
  const range = product.priceCents - floor;
  if (range <= 0) return 0;
  const step = Math.ceil(range / NEGOTIATION_STEPS / 100) * 100;
  return Math.min(Math.max(step, 1), range);
}

export function startState(product: NegotiablePrice): NegotiationState {
  return {
    askingPriceCents: product.priceCents,
    agreedPriceCents: null,
    rounds: 0,
  };
}

/**
 * Respond to a customer's per-unit offer.
 *
 * - An offer at or above the current asking price is accepted at the asking price.
 * - Otherwise the asking price drops one step (never below the last price).
 *   An offer at or above that new price is accepted as offered.
 * - Anything lower gets the new price as a counter-offer; at the last price
 *   the counter is final.
 */
export function respondToOffer(
  product: NegotiablePrice,
  state: NegotiationState,
  offerCents: number,
): { outcome: NegotiationOutcome; next: NegotiationState } {
  if (!isNegotiable(product)) {
    return {
      outcome: { kind: 'fixed', priceCents: product.priceCents },
      next: state,
    };
  }

  const floor = product.minPriceCents!;
  const asking = clamp(state.askingPriceCents, floor, product.priceCents);

  if (offerCents >= asking) {
    return {
      outcome: { kind: 'accepted', agreedPriceCents: asking },
      next: { ...state, askingPriceCents: asking, agreedPriceCents: asking },
    };
  }

  const nextAsking = Math.max(floor, asking - concessionStepCents(product));
  if (offerCents >= nextAsking) {
    return {
      outcome: { kind: 'accepted', agreedPriceCents: offerCents },
      next: {
        askingPriceCents: offerCents,
        agreedPriceCents: offerCents,
        rounds: state.rounds + 1,
      },
    };
  }

  return {
    outcome: {
      kind: 'counter',
      counterPriceCents: nextAsking,
      final: nextAsking === floor,
    },
    next: {
      askingPriceCents: nextAsking,
      agreedPriceCents: null,
      rounds: nextAsking === asking ? state.rounds : state.rounds + 1,
    },
  };
}

/** The answer a negotiation's current state stands for (used to replay a retry). */
export function currentOutcome(
  product: NegotiablePrice,
  state: NegotiationState,
): NegotiationOutcome {
  if (!isNegotiable(product)) {
    return { kind: 'fixed', priceCents: product.priceCents };
  }
  if (state.agreedPriceCents !== null) {
    return { kind: 'accepted', agreedPriceCents: state.agreedPriceCents };
  }
  return {
    kind: 'counter',
    counterPriceCents: state.askingPriceCents,
    final: state.askingPriceCents <= product.minPriceCents!,
  };
}

/** Per-unit price to charge: a still-valid agreed deal, else the first price. */
export function effectiveUnitPrice(
  product: NegotiablePrice,
  negotiation: { agreedPriceCents: number | null; updatedAt: Date } | null,
  now: Date = new Date(),
): number {
  if (
    negotiation === null ||
    negotiation.agreedPriceCents === null ||
    !isNegotiable(product) ||
    now.getTime() - negotiation.updatedAt.getTime() > NEGOTIATION_TTL_MS ||
    negotiation.agreedPriceCents < product.minPriceCents!
  ) {
    return product.priceCents;
  }
  return Math.min(negotiation.agreedPriceCents, product.priceCents);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
