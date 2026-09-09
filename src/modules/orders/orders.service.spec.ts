import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { InventoryService } from '../inventory/inventory.service';
import { OrdersService } from './orders.service';
import { PrismaService } from '../../common/prisma';

describe('OrdersService', () => {
  let service: OrdersService;

  const prisma = {
    order: {
      findUnique: jest.fn(),
    },
    customer: {
      findUnique: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const inventory = {
    reserveInTx: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module = await Test.createTestingModule({
      providers: [
        OrdersService,
        { provide: PrismaService, useValue: prisma },
        { provide: InventoryService, useValue: inventory },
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
      customerId: 'customer-a',
      idempotencyKey: 'key-1',
      items: [],
    };
    prisma.order.findUnique.mockResolvedValue(existing);

    await expect(
      service.checkout('biz-1', {
        customerId: 'customer-a',
        idempotencyKey: 'key-1',
      }),
    ).resolves.toBe(existing);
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
});
