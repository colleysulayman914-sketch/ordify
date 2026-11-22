import { HttpException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../../common/prisma';
import { CartService } from '../cart/cart.service';
import { InventoryService } from '../inventory/inventory.service';
import { OrdersService } from '../orders/orders.service';
import { PriceNegotiationService } from '../products/price-negotiation.service';
import { ProductsService } from '../products/products.service';
import { CommerceToolsService } from './ai.tools';
import type { AiTurnContext } from './ai.types';

describe('CommerceToolsService', () => {
  const products = {
    search: jest.fn(),
    get: jest.fn(),
  };
  const inventory = {
    getByProduct: jest.fn(),
  };
  const cart = {
    get: jest.fn(),
    addItem: jest.fn(),
    removeItem: jest.fn(),
    updateItem: jest.fn(),
  };
  const orders = {
    checkout: jest.fn(),
    getForCustomer: jest.fn(),
  };
  const prisma = {
    conversation: {
      update: jest.fn(),
    },
  };
  const negotiations = {
    offer: jest.fn(),
    unitPrices: jest.fn(),
  };

  const ctx: AiTurnContext = {
    businessId: 'b1',
    customerId: 'c1',
    conversationId: 'conv-1',
    inboundMessageId: 'in-1',
  };

  let service: CommerceToolsService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        CommerceToolsService,
        { provide: ProductsService, useValue: products },
        { provide: InventoryService, useValue: inventory },
        { provide: CartService, useValue: cart },
        { provide: OrdersService, useValue: orders },
        { provide: PrismaService, useValue: prisma },
        { provide: PriceNegotiationService, useValue: negotiations },
      ],
    }).compile();
    service = module.get(CommerceToolsService);
  });

  it('scopes searchProducts to businessId from context', async () => {
    products.search.mockResolvedValue([]);
    await service.execute('searchProducts', { query: 'tea' }, ctx);
    expect(products.search).toHaveBeenCalledWith({
      businessId: 'b1',
      query: 'tea',
    });
  });

  it('createOrder uses wa:{inboundMessageId} idempotency key', async () => {
    orders.checkout.mockResolvedValue({
      id: 'o1',
      status: 'AWAITING_PAYMENT',
      paymentStatus: 'UNPAID',
      totalCents: 100,
      currency: 'GMD',
    });
    await service.execute('createOrder', {}, ctx);
    expect(orders.checkout).toHaveBeenCalledWith('b1', {
      customerId: 'c1',
      idempotencyKey: 'wa:in-1',
      deliveryAddress: undefined,
    });
  });

  it('returns unavailable for cancelOrder and getDeliveryStatus', async () => {
    const cancel = await service.execute('cancelOrder', { orderId: 'o1' }, ctx);
    const delivery = await service.execute('getDeliveryStatus', {}, ctx);
    expect(cancel).toMatchObject({ available: false });
    expect(delivery).toMatchObject({ available: false });
  });

  it('requestHumanSupport marks conversation HANDED_OFF', async () => {
    prisma.conversation.update.mockResolvedValue({});
    const result = await service.execute('requestHumanSupport', {}, ctx);
    expect(prisma.conversation.update).toHaveBeenCalled();
    expect(result).toMatchObject({ handedOff: true });
  });

  it('marks negotiable products without revealing the last price', async () => {
    products.search.mockResolvedValue([
      {
        id: 'p1',
        name: 'Ankara dress',
        priceCents: 100000,
        minPriceCents: 70000,
        currency: 'GMD',
        inventory: { available: 3 },
      },
      {
        id: 'p2',
        name: 'Rice 5kg',
        priceCents: 45000,
        minPriceCents: null,
        currency: 'GMD',
        inventory: { available: 9 },
      },
    ]);
    const result = (await service.execute('searchProducts', {}, ctx)) as {
      products: Array<Record<string, unknown>>;
    };
    expect(result.products[0]).toMatchObject({ negotiable: true });
    expect(result.products[1]).toMatchObject({ negotiable: false });
    expect(JSON.stringify(result)).not.toContain('70000');
    expect(JSON.stringify(result)).not.toContain('minPrice');
  });

  it('relays offers to the negotiation rules', async () => {
    negotiations.offer.mockResolvedValue({
      productId: 'p1',
      productName: 'Ankara dress',
      currency: 'GMD',
      outcome: { kind: 'counter', counterPriceCents: 90000, final: false },
    });
    const result = await service.execute(
      'negotiatePrice',
      { productId: 'p1', offerPriceCents: 50000 },
      ctx,
    );
    expect(negotiations.offer).toHaveBeenCalledWith(
      'b1',
      'c1',
      'p1',
      50000,
      'in-1',
    );
    expect(result).toMatchObject({
      accepted: false,
      counterPriceCents: 90000,
      finalOffer: false,
    });
  });

  it('shows agreed prices in the cart', async () => {
    cart.get.mockResolvedValue({
      id: 'cart-1',
      items: [
        {
          productId: 'p1',
          quantity: 2,
          product: {
            name: 'Ankara dress',
            priceCents: 100000,
            minPriceCents: 70000,
            currency: 'GMD',
          },
        },
      ],
    });
    negotiations.unitPrices.mockResolvedValue(new Map([['p1', 80000]]));
    const result = await service.execute('getCart', {}, ctx);
    expect(result).toMatchObject({
      totalCents: 160000,
      items: [
        {
          priceCents: 80000,
          listPriceCents: 100000,
          bargained: true,
        },
      ],
    });
  });

  it('maps HttpException to error object', async () => {
    products.get.mockRejectedValue(
      new HttpException('Product not found.', 404),
    );
    const result = await service.execute(
      'getProductDetails',
      { productId: 'missing' },
      ctx,
    );
    expect(result).toEqual({ error: 'Product not found.' });
  });
});
