import { HttpException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../../common/prisma';
import { BookingsService } from '../bookings/bookings.service';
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
  const bookings = {
    listServices: jest.fn(),
    homeServiceInfo: jest.fn().mockResolvedValue(null),
    availability: jest.fn(),
    book: jest.fn(),
    customerBookings: jest.fn(),
    cancel: jest.fn(),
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
        { provide: BookingsService, useValue: bookings },
      ],
    }).compile();
    service = module.get(CommerceToolsService);
  });

  it('only offers the tools for what the shop does', () => {
    const names = (sellsProducts: boolean, offersServices: boolean) =>
      service
        .definitions({ sellsProducts, offersServices })
        .map((tool) => tool.name);

    const both = names(true, true);
    expect(both).toEqual(service.definitions().map((tool) => tool.name));
    expect(both).toEqual(
      expect.arrayContaining(['createOrder', 'bookAppointment']),
    );
    expect(names(true, false)).toContain('createOrder');
    expect(names(true, false)).not.toContain('bookAppointment');
    expect(names(false, true)).toContain('bookAppointment');
    expect(names(false, true)).not.toContain('createOrder');
    // Existing orders and bookings can always be looked up.
    for (const list of [names(true, false), names(false, true)]) {
      expect(list).toEqual(
        expect.arrayContaining([
          'getOrderStatus',
          'getMyBookings',
          'cancelBooking',
          'requestHumanSupport',
        ]),
      );
    }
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

  it('books appointments for the customer in context', async () => {
    bookings.book.mockResolvedValue({
      id: 'bk1',
      status: 'CONFIRMED',
      startsAt: new Date('2026-11-25T10:30:00Z'),
      endsAt: new Date('2026-11-25T11:00:00Z'),
      priceCents: 30000,
      currency: 'GMD',
      service: { name: 'Haircut' },
    });
    const result = await service.execute(
      'bookAppointment',
      { serviceId: 's1', startsAt: '2026-11-25T10:30', note: 'skin fade' },
      ctx,
    );
    expect(bookings.book).toHaveBeenCalledWith({
      businessId: 'b1',
      customerId: 'c1',
      conversationId: 'conv-1',
      serviceId: 's1',
      startsAt: '2026-11-25T10:30',
      note: 'skin fade',
    });
    expect(result).toEqual({
      booked: true,
      booking: {
        bookingId: 'bk1',
        service: 'Haircut',
        status: 'CONFIRMED',
        startsAt: '2026-11-25T10:30',
        endsAt: '2026-11-25T11:00',
        priceCents: 30000,
        currency: 'GMD',
      },
    });
  });

  it('books a home visit and returns the fee and total', async () => {
    bookings.book.mockResolvedValue({
      id: 'bk2',
      status: 'CONFIRMED',
      startsAt: new Date('2026-11-25T15:00:00Z'),
      endsAt: new Date('2026-11-25T15:30:00Z'),
      priceCents: 15000,
      currency: 'GMD',
      atHome: true,
      homeArea: 'Kololi',
      homeFeeCents: 10000,
      service: { name: 'Haircut' },
    });
    const result = await service.execute(
      'bookAppointment',
      {
        serviceId: 's1',
        startsAt: '2026-11-25T15:00',
        atHome: true,
        area: 'Kololi',
        address: 'Behind the mosque, blue gate',
      },
      ctx,
    );
    expect(bookings.book).toHaveBeenCalledWith(
      expect.objectContaining({
        conversationId: 'conv-1',
        home: { area: 'Kololi', address: 'Behind the mosque, blue gate' },
      }),
    );
    expect(result).toMatchObject({
      booking: {
        atHome: true,
        homeArea: 'Kololi',
        homeFeeCents: 10000,
        totalCents: 25000,
      },
    });
  });

  it('lists home visit areas with the services', async () => {
    bookings.listServices.mockResolvedValue([
      {
        id: 's1',
        name: 'Haircut',
        description: null,
        priceCents: 15000,
        currency: 'GMD',
        durationMinutes: 30,
        availableAtHome: true,
      },
    ]);
    bookings.homeServiceInfo.mockResolvedValueOnce({
      travelMinutes: 30,
      areas: [{ area: 'Kololi', feeCents: 10000 }],
    });
    await expect(service.execute('listServices', {}, ctx)).resolves.toEqual({
      services: [expect.objectContaining({ id: 's1', availableAtHome: true })],
      homeService: {
        travelMinutes: 30,
        areas: [{ area: 'Kololi', feeCents: 10000 }],
      },
    });
  });

  it("remembers the name the customer asked to be called, for this shop's chat", async () => {
    prisma.conversation.update.mockResolvedValue({});
    await expect(
      service.execute('rememberCustomerName', { name: ' Mama Fatou ' }, ctx),
    ).resolves.toEqual({ saved: true, name: 'Mama Fatou' });
    expect(prisma.conversation.update).toHaveBeenCalledWith({
      where: { id: 'conv-1' },
      data: { customerPreferredName: 'Mama Fatou' },
    });

    prisma.conversation.update.mockClear();
    await expect(
      service.execute('rememberCustomerName', { name: '1234' }, ctx),
    ).resolves.toMatchObject({ saved: false });
    expect(prisma.conversation.update).not.toHaveBeenCalled();
  });

  it("only cancels the customer's own bookings", async () => {
    bookings.cancel.mockResolvedValue({
      id: 'bk1',
      status: 'CANCELLED',
      startsAt: new Date('2026-11-25T10:30:00Z'),
      endsAt: new Date('2026-11-25T11:00:00Z'),
      priceCents: 30000,
      currency: 'GMD',
      service: { name: 'Haircut' },
    });
    await service.execute('cancelBooking', { bookingId: 'bk1' }, ctx);
    expect(bookings.cancel).toHaveBeenCalledWith('b1', 'bk1', {
      customerId: 'c1',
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
