import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ListingStatus, UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { UserAccessService } from '../access/user-access.service';
import { BCRYPT_ROUNDS } from '../auth/auth.service';
import type { AuthUser } from '../common/auth-user';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { PrismaService } from '../prisma/prisma.service';
import { ReviewsService } from '../reviews/reviews.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
    private readonly reviews: ReviewsService,
    private readonly access: UserAccessService,
  ) {}

  async findMe(userId: bigint) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  /** What anyone can see: no email, plus rating and active listing count. */
  async findPublicProfile(id: bigint) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        fullName: true,
        avatarUrl: true,
        bio: true,
        phone: true,
        createdAt: true,
      },
    });
    if (!user) throw new NotFoundException('User not found');

    const [rating, activeListings] = await Promise.all([
      this.reviews.ratingSummary(id),
      this.prisma.listing.count({
        where: { ownerId: id, status: ListingStatus.ACTIVE },
      }),
    ]);
    return { ...user, rating, activeListings };
  }

  updateProfile(userId: bigint, dto: UpdateProfileDto) {
    return this.prisma.user.update({ where: { id: userId }, data: dto });
  }

  async changePassword(userId: bigint, dto: ChangePasswordDto): Promise<void> {
    await this.checkPassword(userId, dto.currentPassword);

    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS) },
    });
  }

  /**
   * Use case: Бүртгэл устгах. Most relations to users are RESTRICT, so the rows that
   * point at the user are removed first, in one transaction; the rest cascade.
   */
  async deleteAccount(user: AuthUser, password: string): Promise<void> {
    if (user.role === UserRole.ADMIN) {
      throw new BadRequestException(
        'Administrators cannot delete their account',
      );
    }
    await this.checkPassword(user.id, password);

    const id = user.id;
    const photos = await this.prisma.listingPhoto.findMany({
      where: { listing: { ownerId: id } },
      select: { cloudinaryPublicId: true },
    });
    await this.prisma.$transaction([
      // Chats the user is in (messages cascade).
      this.prisma.conversation.deleteMany({
        where: { OR: [{ ownerId: id }, { clientId: id }] },
      }),
      // Their requests (reviews on them cascade), then reviews by or about them.
      this.prisma.rentalRequest.deleteMany({ where: { renterId: id } }),
      this.prisma.review.deleteMany({
        where: { OR: [{ authorId: id }, { targetUserId: id }] },
      }),
      // Own listings: photos, amenities, favorites, requests and chats cascade.
      this.prisma.listing.deleteMany({ where: { ownerId: id } }),
      // Favorites, saved searches, notifications and the email code cascade.
      this.prisma.user.delete({ where: { id } }),
    ]);
    this.access.invalidate(id);
    await this.cloudinary.remove(photos.map((p) => p.cloudinaryPublicId));
  }

  private async checkPassword(userId: bigint, password: string) {
    const { passwordHash } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { passwordHash: true },
    });
    if (!(await bcrypt.compare(password, passwordHash))) {
      throw new BadRequestException('Current password is incorrect');
    }
  }

  async uploadAvatar(userId: bigint, file: Express.Multer.File) {
    const image = await this.cloudinary.upload(file, 'avatars');
    return this.prisma.user.update({
      where: { id: userId },
      data: { avatarUrl: image.url },
    });
  }
}
