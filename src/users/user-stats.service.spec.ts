import { ListingStatus, RequestStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ReviewsService } from '../reviews/reviews.service';
import { countByStatus, UserStatsService } from './user-stats.service';

describe('countByStatus', () => {
  it('fills missing statuses with 0', () => {
    expect(
      countByStatus(Object.values(RequestStatus), [
        { status: RequestStatus.APPROVED, _count: { _all: 2 } },
      ]),
    ).toEqual({ PENDING: 0, APPROVED: 2, REJECTED: 0, CANCELLED: 0 });
  });
});

describe('UserStatsService.findMyStats', () => {
  it('combines listing, request and rating numbers', async () => {
    const groupByRequests = jest
      .fn()
      .mockResolvedValueOnce([
        { status: RequestStatus.PENDING, _count: { _all: 3 } },
      ])
      .mockResolvedValueOnce([]);
    const prisma = {
      listing: {
        groupBy: jest.fn().mockResolvedValue([
          { status: ListingStatus.ACTIVE, _count: { _all: 4 } },
          { status: ListingStatus.DRAFT, _count: { _all: 1 } },
        ]),
        aggregate: jest.fn().mockResolvedValue({ _sum: { viewCount: null } }),
      },
      rentalRequest: { groupBy: groupByRequests },
    };
    const reviews = {
      ratingSummary: jest.fn().mockResolvedValue({ average: 4.5, count: 2 }),
    };
    const service = new UserStatsService(
      prisma as unknown as PrismaService,
      reviews as unknown as ReviewsService,
    );

    await expect(service.findMyStats(1n)).resolves.toEqual({
      listings: { DRAFT: 1, ACTIVE: 4, INACTIVE: 0, RENTED: 0, SOLD: 0 },
      totalViews: 0,
      received: { PENDING: 3, APPROVED: 0, REJECTED: 0, CANCELLED: 0 },
      sent: { PENDING: 0, APPROVED: 0, REJECTED: 0, CANCELLED: 0 },
      rating: { average: 4.5, count: 2 },
    });
    expect(groupByRequests).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ where: { listing: { ownerId: 1n } } }),
    );
    expect(groupByRequests).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ where: { renterId: 1n } }),
    );
  });
});
