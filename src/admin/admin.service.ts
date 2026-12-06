import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ListingStatus, Prisma, UserRole } from '@prisma/client';
import { AuthUser } from '../common/auth-user';
import { findPage } from '../common/http/page';
import {
  coverPhotoSelect,
  userBriefSelect,
  withCoverUrl,
} from '../prisma/selects';
import { UserAccessService } from '../access/user-access.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  AdminListingsQueryDto,
  AdminReviewsQueryDto,
  AdminUsersQueryDto,
} from './dto/admin-query.dto';

const adminUserSelect = {
  id: true,
  email: true,
  phone: true,
  fullName: true,
  avatarUrl: true,
  role: true,
  createdAt: true,
  blockedAt: true,
  _count: { select: { listings: true } },
} satisfies Prisma.UserSelect;

const insensitive = (text: string) => ({
  contains: text,
  mode: 'insensitive' as const,
});

/**
 * Use case (ФШ-18): the administrator hides inappropriate listings and reviews and
 * blocks abusive accounts. Listings are hidden with the existing
 * `PATCH /listings/:id/status` (INACTIVE), which already allows ADMIN.
 */
@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: UserAccessService,
  ) {}

  async stats() {
    const [users, blockedUsers, listings, reviews, hiddenReviews] =
      await Promise.all([
        this.prisma.user.count(),
        this.prisma.user.count({ where: { blockedAt: { not: null } } }),
        this.prisma.listing.groupBy({ by: ['status'], _count: true }),
        this.prisma.review.count(),
        this.prisma.review.count({ where: { hiddenAt: { not: null } } }),
      ]);
    const byStatus = Object.fromEntries(
      Object.values(ListingStatus).map((s) => [s, 0]),
    ) as Record<ListingStatus, number>;
    for (const row of listings) byStatus[row.status] = row._count;
    return { users, blockedUsers, listings: byStatus, reviews, hiddenReviews };
  }

  // ---------------------------------------------------------------- users

  async users(query: AdminUsersQueryDto) {
    const q = query.q?.trim();
    const where: Prisma.UserWhereInput = {
      ...(q && {
        OR: [
          { fullName: insensitive(q) },
          { email: insensitive(q) },
          { phone: { contains: q } },
        ],
      }),
      ...(query.blocked !== undefined && {
        blockedAt: query.blocked ? { not: null } : null,
      }),
    };
    const page = await findPage(
      query,
      (p) =>
        this.prisma.user.findMany({
          where,
          select: adminUserSelect,
          orderBy: { id: 'desc' },
          ...p,
        }),
      () => this.prisma.user.count({ where }),
    );
    return page.map(({ _count, ...user }) => ({
      ...user,
      listingsCount: _count.listings,
    }));
  }

  /** Blocked users cannot log in, and their tokens stop working. Admins cannot be blocked. */
  async setBlocked(admin: AuthUser, id: bigint, blocked: boolean) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    if (blocked && (user.id === admin.id || user.role === UserRole.ADMIN)) {
      throw new BadRequestException('Administrators cannot be blocked');
    }
    const { _count, ...updated } = await this.prisma.user.update({
      where: { id },
      data: { blockedAt: blocked ? (user.blockedAt ?? new Date()) : null },
      select: adminUserSelect,
    });
    this.access.invalidate(id);
    return { ...updated, listingsCount: _count.listings };
  }

  // ---------------------------------------------------------------- reviews

  reviews(query: AdminReviewsQueryDto) {
    const where: Prisma.ReviewWhereInput =
      query.hidden === undefined
        ? {}
        : { hiddenAt: query.hidden ? { not: null } : null };
    return findPage(
      query,
      (p) =>
        this.prisma.review.findMany({
          where,
          include: {
            author: { select: userBriefSelect },
            targetUser: { select: userBriefSelect },
          },
          orderBy: { id: 'desc' },
          ...p,
        }),
      () => this.prisma.review.count({ where }),
    );
  }

  /** Hidden reviews disappear from profiles and rating averages. */
  async setHidden(id: bigint, hidden: boolean) {
    const review = await this.prisma.review.findUnique({ where: { id } });
    if (!review) throw new NotFoundException('Review not found');
    return this.prisma.review.update({
      where: { id },
      data: { hiddenAt: hidden ? (review.hiddenAt ?? new Date()) : null },
      include: {
        author: { select: userBriefSelect },
        targetUser: { select: userBriefSelect },
      },
    });
  }

  // ---------------------------------------------------------------- listings

  async listings(query: AdminListingsQueryDto) {
    const q = query.q?.trim();
    const where: Prisma.ListingWhereInput = {
      status: query.status,
      ...(q && {
        OR: [{ title: insensitive(q) }, { address: insensitive(q) }],
      }),
    };
    const page = await findPage(
      query,
      (p) =>
        this.prisma.listing.findMany({
          where,
          select: {
            id: true,
            title: true,
            status: true,
            listingType: true,
            monthlyRent: true,
            salePrice: true,
            createdAt: true,
            viewCount: true,
            photos: coverPhotoSelect,
            owner: { select: { ...userBriefSelect, blockedAt: true } },
          },
          orderBy: { id: 'desc' },
          ...p,
        }),
      () => this.prisma.listing.count({ where }),
    );
    return page.map(withCoverUrl);
  }
}
