import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { AuthUser, JwtPayload } from '../auth-user';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { PrismaService } from '../../prisma/prisma.service';

/** How long a user's blocked flag is cached, so not every request hits the DB. */
const BLOCK_CACHE_MS = 30_000;

/** Global guard: every route needs a valid Bearer token unless marked @Public(). */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  private readonly blockCache = new Map<
    string,
    { blocked: boolean; until: number }
  >();

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const req = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthUser }>();
    const [scheme, token] = req.headers.authorization?.split(' ') ?? [];

    if (scheme !== 'Bearer' || !token) {
      if (isPublic) return true;
      throw new UnauthorizedException('Missing access token');
    }

    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(token);
    } catch {
      if (isPublic) return true;
      throw new UnauthorizedException('Invalid or expired token');
    }
    // An admin can block a user; their tokens then stop working (within BLOCK_CACHE_MS).
    if (await this.isBlocked(payload.sub)) {
      throw new UnauthorizedException('Account is blocked');
    }
    req.user = { id: BigInt(payload.sub), role: payload.role };
    return true;
  }

  private async isBlocked(userId: string): Promise<boolean> {
    const cached = this.blockCache.get(userId);
    if (cached && cached.until > Date.now()) return cached.blocked;
    const user = await this.prisma.user.findUnique({
      where: { id: BigInt(userId) },
      select: { blockedAt: true },
    });
    // A deleted user counts as blocked: the token belongs to nobody.
    const blocked = !user || user.blockedAt !== null;
    this.blockCache.set(userId, {
      blocked,
      until: Date.now() + BLOCK_CACHE_MS,
    });
    return blocked;
  }
}
