import { ListingStatus } from '@prisma/client';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import {
  OptionalEnum,
  OptionalText,
  QueryBoolean,
} from '../../common/dto/validators';

export class AdminUsersQueryDto extends PaginationQueryDto {
  /** Name, email or phone contains. */
  @OptionalText(100)
  q?: string;

  /** true: only blocked users, false: only active users. */
  @QueryBoolean()
  blocked?: boolean;
}

export class AdminReviewsQueryDto extends PaginationQueryDto {
  /** true: only hidden reviews, false: only visible ones. */
  @QueryBoolean()
  hidden?: boolean;
}

export class AdminListingsQueryDto extends PaginationQueryDto {
  /** Title or address contains. */
  @OptionalText(100)
  q?: string;

  @OptionalEnum(ListingStatus)
  status?: ListingStatus;
}
