import { ListingType, PropertyType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { STATS_CACHE_TTL_MS, StatsService } from './stats.service';

const rows = [
  {
    districtId: 1,
    districtName: 'Баянзүрх',
    activeListings: 2,
    avgPricePerSqm: 30000n,
    minPricePerSqm: 25000n,
    maxPricePerSqm: 35000n,
  },
  {
    districtId: 2,
    districtName: 'Налайх',
    activeListings: 0,
    avgPricePerSqm: null,
    minPricePerSqm: null,
    maxPricePerSqm: null,
  },
];

describe('StatsService', () => {
  let queryRaw: jest.Mock;
  let service: StatsService;

  beforeEach(() => {
    queryRaw = jest.fn().mockResolvedValue(rows);
    service = new StatsService({
      $queryRaw: queryRaw,
    } as unknown as PrismaService);
  });

  afterEach(() => jest.restoreAllMocks());

  it('returns numbers, and null prices for districts without listings', async () => {
    await expect(service.districtStats(ListingType.RENT)).resolves.toEqual([
      {
        districtId: 1,
        districtName: 'Баянзүрх',
        activeListings: 2,
        avgPricePerSqm: 30000,
        minPricePerSqm: 25000,
        maxPricePerSqm: 35000,
      },
      {
        districtId: 2,
        districtName: 'Налайх',
        activeListings: 0,
        avgPricePerSqm: null,
        minPricePerSqm: null,
        maxPricePerSqm: null,
      },
    ]);
  });

  it('caches per listingType + propertyType', async () => {
    await service.districtStats(ListingType.RENT);
    await service.districtStats(ListingType.RENT);
    expect(queryRaw).toHaveBeenCalledTimes(1);

    await service.districtStats(ListingType.RENT, PropertyType.APARTMENT);
    await service.districtStats(ListingType.SALE);
    expect(queryRaw).toHaveBeenCalledTimes(3);
  });

  it('queries again after the cache expires', async () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_000);
    await service.districtStats(ListingType.RENT);
    now.mockReturnValue(1_000 + STATS_CACHE_TTL_MS + 1);
    await service.districtStats(ListingType.RENT);
    expect(queryRaw).toHaveBeenCalledTimes(2);
  });

  it('finds one district average', async () => {
    await expect(
      service.districtAvgPricePerSqm(1, ListingType.RENT),
    ).resolves.toBe(30000);
    await expect(
      service.districtAvgPricePerSqm(2, ListingType.RENT),
    ).resolves.toBeNull();
    await expect(
      service.districtAvgPricePerSqm(99, ListingType.RENT),
    ).resolves.toBeNull();
  });
});
