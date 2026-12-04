import { Prisma } from '@prisma/client';
import {
  coverPhotoSelect,
  userContactSelect,
  withCoverUrl,
} from '../prisma/selects';
import { withPricePerSqm } from './listing-pricing';

/** Fields for search results and lists ("cards"). Map with `toListingCard`. */
export const listingCardSelect = {
  id: true,
  ownerId: true,
  listingType: true,
  propertyType: true,
  status: true,
  title: true,
  monthlyRent: true,
  salePrice: true,
  priceNegotiable: true,
  areaM2: true,
  rooms: true,
  floor: true,
  khoroo: true,
  latitude: true,
  longitude: true,
  viewCount: true,
  publishedAt: true,
  createdAt: true,
  district: { select: { id: true, name: true } },
  photos: coverPhotoSelect,
} satisfies Prisma.ListingSelect;

/** Lightweight map markers. Map with `toListingCard`. */
export const listingMapPointSelect = {
  id: true,
  title: true,
  listingType: true,
  propertyType: true,
  monthlyRent: true,
  salePrice: true,
  areaM2: true,
  latitude: true,
  longitude: true,
  photos: coverPhotoSelect,
} satisfies Prisma.ListingSelect;

/** Everything for the listing detail page. Map with `toListingDetail`. */
export const listingDetailInclude = {
  district: true,
  photos: {
    select: { id: true, url: true, sortOrder: true },
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
  },
  amenities: { select: { amenity: true } },
  owner: { select: { ...userContactSelect, createdAt: true } },
} satisfies Prisma.ListingInclude;

type ListingDetailRow = Prisma.ListingGetPayload<{
  include: typeof listingDetailInclude;
}>;

/** Flattens `amenities: [{ amenity }]` → `amenities: [amenity]`. */
export function toListingDetail({ amenities, ...rest }: ListingDetailRow) {
  return withPricePerSqm({
    ...rest,
    amenities: amenities.map((a) => a.amenity),
  });
}

/** Card or map point row → `coverUrl` + `pricePerSqm`. */
export function toListingCard<
  T extends Parameters<typeof withPricePerSqm>[0] & {
    photos: { url: string }[];
  },
>(row: T) {
  return withPricePerSqm(withCoverUrl(row));
}
