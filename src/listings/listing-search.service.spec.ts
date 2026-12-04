import { BadRequestException } from '@nestjs/common';
import { ListingStatus, ListingType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  ListingSearchService,
  sortByPricePerSqm,
} from './listing-search.service';

describe('ListingSearchService.buildWhere', () => {
  const service = new ListingSearchService({} as PrismaService);

  it('only searches ACTIVE listings', () => {
    expect(service.buildWhere({}).status).toBe(ListingStatus.ACTIVE);
  });

  it('applies the price range to monthlyRent for RENT', () => {
    const where = service.buildWhere({
      listingType: ListingType.RENT,
      minPrice: 100,
      maxPrice: 200,
    });
    expect(where.AND).toEqual([
      {
        listingType: ListingType.RENT,
        monthlyRent: { gte: 100n, lte: 200n },
      },
    ]);
  });

  it('applies the price range to both types when listingType is omitted', () => {
    const where = service.buildWhere({ maxPrice: 500 });
    expect(where.AND).toContainEqual({
      OR: [
        { listingType: ListingType.RENT, monthlyRent: { lte: 500n } },
        { listingType: ListingType.SALE, salePrice: { lte: 500n } },
      ],
    });
  });

  it('requires every amenity', () => {
    const where = service.buildWhere({ amenityIds: [1, 2] });
    expect(where.AND).toEqual([
      { amenities: { some: { amenityId: 1 } } },
      { amenities: { some: { amenityId: 2 } } },
    ]);
  });

  it('rejects an inverted price range', () => {
    expect(() => service.buildWhere({ minPrice: 10, maxPrice: 1 })).toThrow(
      BadRequestException,
    );
  });

  it('rejects a partial bounding box', () => {
    expect(() => service.buildWhere({ minLat: 47 })).toThrow(
      BadRequestException,
    );
  });
});

describe('sortByPricePerSqm', () => {
  const row = (id: number, monthlyRent: number | null, areaM2: number) => ({
    id: BigInt(id),
    listingType: ListingType.RENT,
    monthlyRent: monthlyRent === null ? null : BigInt(monthlyRent),
    salePrice: null,
    areaM2,
  });
  const rows = [
    row(1, 1_000_000, 50), // 20 000 / m²
    row(2, 1_000_000, 100), // 10 000 / m²
    row(3, null, 40), // no price → last
    row(4, 2_000_000, 100), // 20 000 / m², newer than 1
  ];

  it('sorts ascending, missing values last, ties newest first', () => {
    expect(sortByPricePerSqm(rows, 'asc')).toEqual([2n, 4n, 1n, 3n]);
  });

  it('sorts descending, missing values still last', () => {
    expect(sortByPricePerSqm(rows, 'desc')).toEqual([4n, 1n, 2n, 3n]);
  });
});
