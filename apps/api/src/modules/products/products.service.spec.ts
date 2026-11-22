import { Test } from '@nestjs/testing';
import { PrismaService } from '../../common/prisma';
import { ProductsService } from './products.service';

describe('ProductsService list summary', () => {
  let service: ProductsService;

  const prisma = {
    product: {
      count: jest.fn(),
      findMany: jest.fn(),
    },
    inventory: {
      aggregate: jest.fn(),
    },
    $queryRaw: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.product.count.mockResolvedValueOnce(25).mockResolvedValueOnce(20);
    prisma.inventory.aggregate.mockResolvedValue({
      _sum: { available: 40, sold: 12 },
    });
    prisma.$queryRaw.mockResolvedValue([{ count: 3 }]);
    prisma.product.findMany.mockResolvedValue([{ id: 'prod-1' }]);

    const module = await Test.createTestingModule({
      providers: [
        ProductsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get(ProductsService);
  });

  it('reports low stock and units sold for the whole catalogue', async () => {
    const result = await service.list('biz-1', { page: 1, pageSize: 10 });

    expect(result.total).toBe(25);
    expect(result.items).toHaveLength(1);
    expect(result.summary).toEqual({
      activeCount: 20,
      stockTotal: 40,
      soldTotal: 12,
      lowStockCount: 3,
    });
    expect(prisma.$queryRaw).toHaveBeenCalled();
    expect(prisma.product.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 0, take: 10 }),
    );
  });
});
