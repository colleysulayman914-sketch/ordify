import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { newId } from '../../common/ids';
import { PrismaService } from '../../common/prisma';
import {
  NEGOTIATION_TTL_MS,
  currentOutcome,
  effectiveUnitPrice,
  respondToOffer,
  startState,
  type NegotiationOutcome,
} from './price-negotiation';

export interface OfferResult {
  productId: string;
  productName: string;
  currency: string;
  outcome: NegotiationOutcome;
}

@Injectable()
export class PriceNegotiationService {
  constructor(private readonly prisma: PrismaService) {}

  /** Handle one customer offer (per unit, in bututs) for one product. */
  async offer(
    businessId: string,
    customerId: string,
    productId: string,
    offerCents: number,
    /** Inbound message that carried the offer, so retries are not double-counted. */
    messageId: string | null = null,
    now: Date = new Date(),
  ): Promise<OfferResult> {
    if (!Number.isInteger(offerCents) || offerCents < 1) {
      throw new BadRequestException('Offer must be a positive amount.');
    }
    const product = await this.prisma.product.findFirst({
      where: { id: productId, businessId, active: true },
    });
    if (product === null) {
      throw new NotFoundException('Product not found.');
    }

    const existing = await this.prisma.priceNegotiation.findUnique({
      where: {
        businessId_customerId_productId: { businessId, customerId, productId },
      },
    });
    const fresh =
      existing !== null &&
      now.getTime() - existing.updatedAt.getTime() <= NEGOTIATION_TTL_MS;
    const result = (outcome: NegotiationOutcome): OfferResult => ({
      productId: product.id,
      productName: product.name,
      currency: product.currency,
      outcome,
    });

    // Same message processed again (job retry): repeat the earlier answer.
    if (fresh && messageId !== null && existing.lastMessageId === messageId) {
      return result(currentOutcome(product, existing));
    }

    const state = fresh ? existing : startState(product);
    const { outcome, next } = respondToOffer(product, state, offerCents);

    if (outcome.kind !== 'fixed') {
      await this.prisma.priceNegotiation.upsert({
        where: {
          businessId_customerId_productId: {
            businessId,
            customerId,
            productId,
          },
        },
        create: {
          id: newId(),
          businessId,
          customerId,
          productId,
          askingPriceCents: next.askingPriceCents,
          agreedPriceCents: next.agreedPriceCents,
          rounds: next.rounds,
          lastMessageId: messageId,
        },
        update: {
          askingPriceCents: next.askingPriceCents,
          agreedPriceCents: next.agreedPriceCents,
          rounds: next.rounds,
          lastMessageId: messageId,
        },
      });
    }

    return result(outcome);
  }

  /** Per-unit prices this customer will pay, keyed by product id. */
  async unitPrices(
    businessId: string,
    customerId: string,
    products: Array<{
      id: string;
      priceCents: number;
      minPriceCents: number | null;
    }>,
    now: Date = new Date(),
  ): Promise<Map<string, number>> {
    const negotiations = await this.prisma.priceNegotiation.findMany({
      where: {
        businessId,
        customerId,
        productId: { in: products.map((p) => p.id) },
      },
    });
    const byProduct = new Map(negotiations.map((n) => [n.productId, n]));
    return new Map(
      products.map((p) => [
        p.id,
        effectiveUnitPrice(p, byProduct.get(p.id) ?? null, now),
      ]),
    );
  }
}
