import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { InventoryService } from '../inventory/inventory.service';
import { PaymentsService } from '../payments/payments.service';
import { OrdersService } from './orders.service';
import { PrismaService } from '../../common/prisma';

describe('OrdersService', () => {
  let service: OrdersService;

  const prisma = {
    order: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
    },
    customer: {
      findUnique: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const inventory = {
    reserveInTx: jest.fn(),
  };

  const payments = {
    createForOrder: jest.fn(),
    ensurePaymentForOrder: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module = await Test.createTestingModule({
      providers: [
        OrdersService,
        { provide: PrismaService, useValue: prisma },
        { provide: InventoryService, useValue: inventory },
        { provide: PaymentsService, useValue: payments },
      ],
    }).compile();

    service = module.get(OrdersService);
  });

  it('rejects idempotency key reuse with a different customer', async () => {
    prisma.order.findUnique.mockResolvedValue({
      id: 'order-1',
      customerId: 'customer-a',
      idempotencyKey: 'key-1',
      items: [],
      payment: null,
    });

    await expect(
      service.checkout('biz-1', {
        customerId: 'customer-b',
        idempotencyKey: 'key-1',
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('returns existing order for matching idempotency replay', async () => {
    const existing = {
      id: 'order-1',
      businessId: 'biz-1',
      customerId: 'customer-a',
      idempotencyKey: 'key-1',
      status: 'AWAITING_PAYMENT',
      paymentStatus: 'UNPAID',
      subtotalCents: 1000,
      deliveryCents: 0,
      totalCents: 1000,
      currency: 'GMD',
      deliveryAddress: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      items: [],
      payment: null,
    };
    prisma.order.findUnique.mockResolvedValue(existing);
    payments.ensurePaymentForOrder.mockResolvedValue({
      id: 'pay-1',
      sessionId: 'cos-1',
      launchUrl: 'http://localhost:3001/pay/pay-1',
      status: 'PENDING',
      expiresAt: new Date(Date.now() + 60_000),
      amountCents: 1000,
      currency: 'GMD',
    });

    await expect(
      service.checkout('biz-1', {
        customerId: 'customer-a',
        idempotencyKey: 'key-1',
      }),
    ).resolves.toMatchObject({
      id: 'order-1',
      payment: expect.objectContaining({ sessionId: 'cos-1' }),
    });
    expect(payments.ensurePaymentForOrder).toHaveBeenCalled();
  });

  it('requires customer to exist before checkout', async () => {
    prisma.order.findUnique.mockResolvedValue(null);
    prisma.customer.findUnique.mockResolvedValue(null);

    await expect(
      service.checkout('biz-1', {
        customerId: 'missing',
        idempotencyKey: 'key-2',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('getForCustomer returns a scoped order by id', async () => {
    const order = { id: 'o1', customerId: 'c1', items: [] };
    prisma.order.findFirst.mockResolvedValue(order);

    await expect(service.getForCustomer('biz-1', 'c1', 'o1')).resolves.toBe(
      order,
    );
    expect(prisma.order.findFirst).toHaveBeenCalledWith({
      where: { id: 'o1', businessId: 'biz-1', customerId: 'c1' },
      include: { items: true, payment: true },
    });
  });

  it('getForCustomer returns the latest order when id omitted', async () => {
    const order = { id: 'o2', customerId: 'c1', items: [] };
    prisma.order.findFirst.mockResolvedValue(order);

    await expect(service.getForCustomer('biz-1', 'c1')).resolves.toBe(order);
    expect(prisma.order.findFirst).toHaveBeenCalledWith({
      where: { businessId: 'biz-1', customerId: 'c1' },
      include: { items: true, payment: true },
      orderBy: { createdAt: 'desc' },
    });
  });

  it('getForCustomer throws when no orders exist', async () => {
    prisma.order.findFirst.mockResolvedValue(null);
    await expect(service.getForCustomer('biz-1', 'c1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
