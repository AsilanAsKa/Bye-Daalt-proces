import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ListingStatus, ListingType, Prisma, UserRole } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { CompareListingsQueryDto } from './dto/compare-listings-query.dto';
import { ListingCompareService } from './listing-compare.service';

function row(
  id: number,
  overrides: {
    listingType?: ListingType;
    status?: ListingStatus;
    ownerId?: bigint;
    price?: number;
    area?: number;
  } = {},
) {
  const listingType = overrides.listingType ?? ListingType.RENT;
  const price = BigInt(overrides.price ?? 1_000_000);
  return {
    id: BigInt(id),
    ownerId: overrides.ownerId ?? 100n,
    listingType,
    status: overrides.status ?? ListingStatus.ACTIVE,
    monthlyRent: listingType === ListingType.RENT ? price : null,
    salePrice: listingType === ListingType.SALE ? price : null,
    areaM2: new Prisma.Decimal(overrides.area ?? 50),
    amenities: [],
  };
}

function setup(rows: ReturnType<typeof row>[], favoriteIds: bigint[] = []) {
  const prisma = {
    listing: { findMany: jest.fn().mockResolvedValue(rows) },
    favorite: {
      findMany: jest
        .fn()
        .mockResolvedValue(favoriteIds.map((listingId) => ({ listingId }))),
    },
  };
  return new ListingCompareService(prisma as unknown as PrismaService);
}

describe('ListingCompareService', () => {
  const viewer = { id: 7n, role: UserRole.USER };

  it('returns items in request order with a summary', async () => {
    const service = setup(
      [
        row(1, { price: 1_000_000, area: 50 }), // 20 000 / m²
        row(2, { price: 1_200_000, area: 80 }), // 15 000 / m²
        row(3, { price: 900_000, area: 36 }), // 25 000 / m²
      ],
      [2n],
    );

    const result = await service.compare([3, 1, 2], viewer);

    expect(result.listingType).toBe(ListingType.RENT);
    expect(result.items.map((i) => i.id)).toEqual([3n, 1n, 2n]);
    expect(result.items.map((i) => i.pricePerSqm)).toEqual([
      25000, 20000, 15000,
    ]);
    expect(result.items.map((i) => i.diffFromAvgPct)).toEqual([25, 0, -25]);
    expect(result.items.map((i) => i.isFavorite)).toEqual([false, false, true]);
    expect(result.summary).toEqual({
      avgPricePerSqm: 20000,
      best: { pricePerSqm: 2n, price: 3n, area: 2n },
    });
  });

  it('rejects mixed listing types', async () => {
    const service = setup([row(1), row(2, { listingType: ListingType.SALE })]);
    await expect(service.compare([1, 2])).rejects.toThrow(
      new BadRequestException('Listings must have the same listingType'),
    );
  });

  it('404s when a listing does not exist', async () => {
    const service = setup([row(1)]);
    await expect(service.compare([1, 2])).rejects.toThrow(NotFoundException);
  });

  it('404s on someone else’s draft, but shows it to its owner', async () => {
    const rows = [row(1), row(2, { status: ListingStatus.DRAFT, ownerId: 9n })];
    await expect(setup(rows).compare([1, 2], viewer)).rejects.toThrow(
      NotFoundException,
    );
    const owner = { id: 9n, role: UserRole.USER };
    const result = await setup(rows).compare([1, 2], owner);
    expect(result.items.map((i) => i.isOwner)).toEqual([false, true]);
  });
});

describe('CompareListingsQueryDto', () => {
  const errorsFor = (ids: unknown) =>
    validateSync(plainToInstance(CompareListingsQueryDto, { ids })).length;

  it('accepts 2–4 unique ids, comma-separated or repeated', () => {
    expect(errorsFor('1,2')).toBe(0);
    expect(errorsFor(['1', '2', '3', '4'])).toBe(0);
  });

  it('rejects too few, too many, duplicates and non-numbers', () => {
    expect(errorsFor(undefined)).toBe(1);
    expect(errorsFor('1')).toBe(1);
    expect(errorsFor('1,2,3,4,5')).toBe(1);
    expect(errorsFor('1,1')).toBe(1);
    expect(errorsFor('1,abc')).toBe(1);
    expect(errorsFor('0,1')).toBe(1);
  });
});
