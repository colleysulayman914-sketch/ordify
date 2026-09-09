import { HttpException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../../common/prisma';
import { CartService } from '../cart/cart.service';
import { InventoryService } from '../inventory/inventory.service';
import { OrdersService } from '../orders/orders.service';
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
