import { Injectable } from '@nestjs/common';
import { ListingStatus, RequestStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ReviewsService } from '../reviews/reviews.service';

/** Use case: Хувийн самбар — my listings, requests and rating in numbers. */
@Injectable()
export class UserStatsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reviews: ReviewsService,
  ) {}

  async findMyStats(userId: bigint) {
    const [listings, views, received, sent, rating] = await Promise.all([
      this.prisma.listing.groupBy({
        by: ['status'],
        where: { ownerId: userId },
        _count: { _all: true },
      }),
      this.prisma.listing.aggregate({
        where: { ownerId: userId },
        _sum: { viewCount: true },
      }),
      this.prisma.rentalRequest.groupBy({
        by: ['status'],
        where: { listing: { ownerId: userId } },
        _count: { _all: true },
      }),
      this.prisma.rentalRequest.groupBy({
        by: ['status'],
        where: { renterId: userId },
        _count: { _all: true },
      }),
      this.reviews.ratingSummary(userId),
    ]);

    return {
      listings: countByStatus(Object.values(ListingStatus), listings),
      totalViews: views._sum.viewCount ?? 0,
      received: countByStatus(Object.values(RequestStatus), received),
      sent: countByStatus(Object.values(RequestStatus), sent),
      rating,
    };
  }
}

/** groupBy rows → `{ STATUS: count }` with every status present (0 when missing). */
export function countByStatus<S extends string>(
  statuses: S[],
  rows: { status: S; _count: { _all: number } }[],
): Record<S, number> {
  const counts = Object.fromEntries(statuses.map((s) => [s, 0])) as Record<
    S,
    number
  >;
  for (const row of rows) counts[row.status] = row._count._all;
  return counts;
}
