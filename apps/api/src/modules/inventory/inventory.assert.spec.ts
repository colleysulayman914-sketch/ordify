import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ConflictError } from '../../common/errors';
import { PrismaService } from '../../common/prisma';
import { InventoryService } from './inventory.service';

describe('InventoryService stock assertions', () => {
  let service: InventoryService;

  const prisma = {
    product: {
      findFirst: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        InventoryService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();
    service = module.get(InventoryService);
  });

  describe('assertAvailableForOrderItems', () => {
    it('passes when available stock covers all lines', async () => {
      prisma.product.findFirst.mockResolvedValue({
        id: 'prod-1',
        name: 'Widget',
        active: true,
        inventory: { available: 5, reserved: 0 },
      });

      await expect(
        service.assertAvailableForOrderItems('biz-1', [
          { productId: 'prod-1', quantity: 2 },
        ]),
      ).resolves.toBeUndefined();
    });

    it('throws when available stock is insufficient', async () => {
      prisma.product.findFirst.mockResolvedValue({
        id: 'prod-1',
        name: 'Widget',
        active: true,
        inventory: { available: 1, reserved: 0 },
      });

      await expect(
        service.assertAvailableForOrderItems('biz-1', [
          { productId: 'prod-1', quantity: 2 },
        ]),
      ).rejects.toBeInstanceOf(ConflictError);
    });

    it('throws when product is inactive', async () => {
      prisma.product.findFirst.mockResolvedValue({
        id: 'prod-1',
        name: 'Widget',
        active: false,
        inventory: { available: 5, reserved: 0 },
      });

      await expect(
        service.assertAvailableForOrderItems('biz-1', [
          { productId: 'prod-1', quantity: 1 },
        ]),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('throws when product is missing', async () => {
      prisma.product.findFirst.mockResolvedValue(null);

      await expect(
        service.assertAvailableForOrderItems('biz-1', [
          { productId: 'prod-1', quantity: 1 },
        ]),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('assertReservedForOrderItems', () => {
    it('passes when reserved stock covers all lines', async () => {
      prisma.product.findFirst.mockResolvedValue({
        id: 'prod-1',
        name: 'Widget',
        active: true,
        inventory: { available: 3, reserved: 2 },
      });

      await expect(
        service.assertReservedForOrderItems('biz-1', [
          { productId: 'prod-1', quantity: 2 },
        ]),
      ).resolves.toBeUndefined();
    });

    it('throws when reserved stock is insufficient', async () => {
      prisma.product.findFirst.mockResolvedValue({
        id: 'prod-1',
        name: 'Widget',
        active: true,
        inventory: { available: 5, reserved: 0 },
      });

      await expect(
        service.assertReservedForOrderItems('biz-1', [
          { productId: 'prod-1', quantity: 1 },
        ]),
      ).rejects.toBeInstanceOf(ConflictError);
    });
  });
});
