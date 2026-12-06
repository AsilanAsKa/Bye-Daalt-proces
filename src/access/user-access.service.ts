import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/** How long a user's flags are cached, so not every request hits the DB. */
const CACHE_MS = 30_000;

export interface UserAccess {
  blocked: boolean;
  emailVerified: boolean;
}

/**
 * Per-request access flags of a token's user (blocked by an admin, email verified).
 * Cached briefly; call `invalidate` after changing either flag so it applies at once.
 */
@Injectable()
export class UserAccessService {
  private readonly cache = new Map<
    string,
    { value: UserAccess | null; until: number }
  >();

  constructor(private readonly prisma: PrismaService) {}

  /** `null` when the user no longer exists. */
  async get(userId: bigint | string): Promise<UserAccess | null> {
    const key = userId.toString();
    const cached = this.cache.get(key);
    if (cached && cached.until > Date.now()) return cached.value;
    const user = await this.prisma.user.findUnique({
      where: { id: BigInt(key) },
      select: { blockedAt: true, emailVerifiedAt: true },
    });
    const value = user && {
      blocked: user.blockedAt !== null,
      emailVerified: user.emailVerifiedAt !== null,
    };
    this.cache.set(key, { value, until: Date.now() + CACHE_MS });
    return value;
  }

  invalidate(userId: bigint | string) {
    this.cache.delete(userId.toString());
  }
}
