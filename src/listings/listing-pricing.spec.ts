import { ListingType, Prisma } from '@prisma/client';
import {
  diffFromAvgPct,
  pricePerSqm,
  withPricePerSqm,
} from './listing-pricing';

describe('pricePerSqm', () => {
  it('uses monthlyRent for RENT', () => {
    expect(
      pricePerSqm({
        listingType: ListingType.RENT,
        monthlyRent: 1_500_000n,
        salePrice: null,
        areaM2: new Prisma.Decimal(56),
      }),
    ).toBe(26786);
  });

  it('uses salePrice for SALE', () => {
    expect(
      pricePerSqm({
        listingType: ListingType.SALE,
        monthlyRent: null,
        salePrice: 235_000_000n,
        areaM2: new Prisma.Decimal('58.00'),
      }),
    ).toBe(4051724);
  });

  it('is null without a price or area', () => {
    expect(
      pricePerSqm({
        listingType: ListingType.SALE,
        monthlyRent: 100n,
        salePrice: null,
        areaM2: 10,
      }),
    ).toBeNull();
    expect(
      pricePerSqm({
        listingType: ListingType.RENT,
        monthlyRent: 100n,
        salePrice: null,
        areaM2: 0,
      }),
    ).toBeNull();
  });

  it('keeps the other fields', () => {
    const row = {
      id: 1n,
      listingType: ListingType.RENT,
      monthlyRent: 1000n,
      salePrice: null,
      areaM2: 10,
    };
    expect(withPricePerSqm(row)).toEqual({ ...row, pricePerSqm: 100 });
  });
});

describe('diffFromAvgPct', () => {
  it('rounds to one decimal', () => {
    expect(diffFromAvgPct(110, 100)).toBe(10);
    expect(diffFromAvgPct(26786, 31250)).toBe(-14.3);
  });

  it('is null when a value is missing', () => {
    expect(diffFromAvgPct(null, 100)).toBeNull();
    expect(diffFromAvgPct(100, null)).toBeNull();
    expect(diffFromAvgPct(100, 0)).toBeNull();
  });
});
