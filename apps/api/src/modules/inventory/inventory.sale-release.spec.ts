import { ConflictError } from '../../common/errors';
import { InventoryTxnType } from '../../generated/prisma/client';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../../common/prisma';
import { InventoryService } from './inventory.service';

describe('InventoryService sale/release', () => {
  let service: InventoryService;

  const tx = {
    inventory: {
      updateMany: jest.fn(),
      findUniqueOrThrow: jest.fn(),
    },
    inventoryTransaction: {
      create: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      providers: [InventoryService, { provide: PrismaService, useValue: {} }],
    }).compile();
    service = module.get(InventoryService);
  });

  it('saleInTx moves reserved to sold', async () => {
    tx.inventory.updateMany.mockResolvedValue({ count: 1 });
    tx.inventory.findUniqueOrThrow.mockResolvedValue({
      id: 'inv-1',
      available: 5,
      reserved: 0,
      sold: 2,
    });

    await service.saleInTx(tx as never, 'inv-1', 2);

    expect(tx.inventory.updateMany).toHaveBeenCalledWith({
      where: { id: 'inv-1', reserved: { gte: 2 } },
      data: {
        reserved: { decrement: 2 },
        sold: { increment: 2 },
      },
    });
    expect(tx.inventoryTransaction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: InventoryTxnType.SALE }),
      }),
    );
  });

  it('saleInTx throws when reserved is insufficient', async () => {
    tx.inventory.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      service.saleInTx(tx as never, 'inv-1', 2),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('soldFromAvailableInTx moves available to sold', async () => {
    tx.inventory.updateMany.mockResolvedValue({ count: 1 });
    tx.inventory.findUniqueOrThrow.mockResolvedValue({
      id: 'inv-1',
      available: 3,
      reserved: 0,
      sold: 2,
    });

    await service.soldFromAvailableInTx(tx as never, 'inv-1', 2);

    expect(tx.inventory.updateMany).toHaveBeenCalledWith({
      where: { id: 'inv-1', available: { gte: 2 } },
      data: {
        available: { decrement: 2 },
        sold: { increment: 2 },
      },
    });
  });

  it('releaseInTx moves reserved to available', async () => {
    tx.inventory.updateMany.mockResolvedValue({ count: 1 });
    tx.inventory.findUniqueOrThrow.mockResolvedValue({
      id: 'inv-1',
      available: 7,
      reserved: 0,
      sold: 0,
    });

    await service.releaseInTx(tx as never, 'inv-1', 2);

    expect(tx.inventory.updateMany).toHaveBeenCalledWith({
      where: { id: 'inv-1', reserved: { gte: 2 } },
      data: {
        reserved: { decrement: 2 },
        available: { increment: 2 },
      },
    });
    expect(tx.inventoryTransaction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: InventoryTxnType.RELEASE }),
      }),
    );
  });
});
