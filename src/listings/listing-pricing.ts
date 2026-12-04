import { BadRequestException } from '@nestjs/common';
import { ListingType, Prisma } from '@prisma/client';
import { CreateListingDto } from './dto/create-listing.dto';
import { UpdateListingDto } from './dto/update-listing.dto';

type PriceFields = Pick<
  CreateListingDto,
  'monthlyRent' | 'deposit' | 'minMonths' | 'utilitiesIncluded' | 'salePrice'
>;

/** RENT needs monthlyRent, SALE needs salePrice (the DB has the same CHECK). */
export function assertPriceFor(type: ListingType, dto: PriceFields) {
  if (type === ListingType.RENT && dto.monthlyRent === undefined) {
    throw new BadRequestException('monthlyRent is required for RENT listings');
  }
  if (type === ListingType.SALE && dto.salePrice === undefined) {
    throw new BadRequestException('salePrice is required for SALE listings');
  }
}

/**
 * Only the price columns that belong to the listing type; the others are ignored.
 * Undefined values are skipped by Prisma, so on update they mean "unchanged".
 */
export function priceColumns(type: ListingType, dto: PriceFields) {
  if (type === ListingType.RENT) {
    return {
      monthlyRent: toBigInt(dto.monthlyRent),
      deposit: toBigInt(dto.deposit),
      minMonths: dto.minMonths,
      utilitiesIncluded: dto.utilitiesIncluded,
    };
  }
  return { salePrice: toBigInt(dto.salePrice) };
}

/** Non-price fields of the DTO, converted to DB types. */
export function toListingFields<T extends UpdateListingDto | CreateListingDto>(
  dto: T,
) {
  const {
    amenityIds,
    monthlyRent,
    deposit,
    minMonths,
    utilitiesIncluded,
    salePrice,
    availableFrom,
    ...fields
  } = dto;
  return {
    ...fields,
    availableFrom: availableFrom ? new Date(availableFrom) : undefined,
  };
}

function toBigInt(value?: number) {
  return value === undefined ? undefined : BigInt(value);
}

// ---------------------------------------------------------------- price per m²

export interface PricedListing {
  listingType: ListingType;
  monthlyRent: bigint | null;
  salePrice: bigint | null;
  areaM2: Prisma.Decimal | number;
}

/**
 * Whole MNT per m²: monthly rent for RENT, sale price for SALE, divided by area.
 * Null when the price is missing. The district stats SQL uses the same formula.
 */
export function pricePerSqm(listing: PricedListing): number | null {
  const price =
    listing.listingType === ListingType.RENT
      ? listing.monthlyRent
      : listing.salePrice;
  const area = Number(listing.areaM2);
  if (price === null || !(area > 0)) return null;
  return Math.round(Number(price) / area);
}

/** Adds `pricePerSqm` to a listing row (cards, map points, detail). */
export function withPricePerSqm<T extends PricedListing>(listing: T) {
  return { ...listing, pricePerSqm: pricePerSqm(listing) };
}

/** Percent difference from an average, one decimal; null when either side is missing. */
export function diffFromAvgPct(
  value: number | null,
  average: number | null,
): number | null {
  if (value === null || average === null || average === 0) return null;
  return Math.round(((value - average) / average) * 1000) / 10;
}
