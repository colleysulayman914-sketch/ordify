import { BusinessCategory } from '../../generated/prisma/client';
import { BusinessesService } from './businesses.service';

/** A shop can sell products, offer services, or both. */
describe('BusinessesService offering', () => {
  const prisma = {
    business: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
    businessMember: { create: jest.fn() },
    booking: { count: jest.fn() },
    $transaction: jest.fn(),
  };
  const subscriptions = {
    createPendingForBusiness: jest.fn(),
    getStatus: jest.fn(),
  };
  const service = new BusinessesService(
    prisma as never,
    subscriptions as never,
  );
  const signup = {
    name: 'Kairaba Pharmacy',
    slug: 'kairaba-pharmacy',
    category: BusinessCategory.PHARMACY,
    whatsappCountryCode: '220',
    whatsappPhoneNumber: '7654321',
  };

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.business.findUnique.mockResolvedValue(null);
    prisma.business.create.mockImplementation(async ({ data }) => data);
    prisma.business.update.mockImplementation(async ({ data }) => data);
    prisma.booking.count.mockResolvedValue(0);
    prisma.$transaction.mockImplementation(async (run) => run(prisma));
  });

  it('lets a pharmacy also offer services from sign-up', async () => {
    const created = await service.create('u1', {
      ...signup,
      sellsProducts: true,
      offersServices: true,
    });
    expect(created).toMatchObject({
      sellsProducts: true,
      offersServices: true,
    });
  });

  it('uses the usual offering of the category when nothing is chosen', async () => {
    expect(await service.create('u1', signup)).toMatchObject({
      sellsProducts: true,
      offersServices: false,
    });
    expect(
      await service.create('u1', {
        ...signup,
        category: BusinessCategory.BARBER_SALON,
      }),
    ).toMatchObject({ sellsProducts: false, offersServices: true });
  });

  it('refuses a shop that offers nothing', async () => {
    await expect(
      service.create('u1', {
        ...signup,
        sellsProducts: false,
        offersServices: false,
      }),
    ).rejects.toThrow('products, services or both');
  });

  describe('changing it later', () => {
    const shop = (sellsProducts: boolean, offersServices: boolean) =>
      prisma.business.findUnique.mockResolvedValue({
        id: 'b1',
        category: BusinessCategory.PHARMACY,
        sellsProducts,
        offersServices,
      });

    it('turns services on and leaves products alone', async () => {
      shop(true, false);
      expect(await service.update('b1', { offersServices: true })).toEqual({
        sellsProducts: true,
        offersServices: true,
      });
    });

    it('adds what a new category usually offers, removing nothing', async () => {
      shop(true, false);
      expect(
        await service.update('b1', { category: BusinessCategory.SPA_WELLNESS }),
      ).toMatchObject({ sellsProducts: true, offersServices: true });
    });

    it('refuses to turn both off', async () => {
      shop(true, false);
      await expect(
        service.update('b1', { sellsProducts: false }),
      ).rejects.toThrow('products, services or both');
    });

    it('keeps services on while bookings are coming up', async () => {
      shop(true, true);
      prisma.booking.count.mockResolvedValue(2);
      await expect(
        service.update('b1', { offersServices: false }),
      ).rejects.toThrow('2 upcoming bookings');

      prisma.booking.count.mockResolvedValue(0);
      expect(
        await service.update('b1', { offersServices: false }),
      ).toMatchObject({ offersServices: false });
    });
  });
});
