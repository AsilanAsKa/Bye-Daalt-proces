import { ListingType, PropertyType } from '@prisma/client';
import { Enum, OptionalEnum } from '../../common/dto/validators';

export class DistrictStatsQueryDto {
  /** Required: rent and sale prices are not comparable. */
  @Enum(ListingType)
  listingType!: ListingType;

  @OptionalEnum(PropertyType)
  propertyType?: PropertyType;
}
