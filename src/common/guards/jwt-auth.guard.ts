import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { UserAccessService } from '../../access/user-access.service';
import { AuthUser, JwtPayload } from '../auth-user';
import { ALLOW_UNVERIFIED_KEY } from '../decorators/allow-unverified.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

/**
 * Global guard: every route needs a valid Bearer token unless marked @Public().
 * Blocked users are rejected everywhere; users with an unverified email only reach
 * @Public() and @AllowUnverified() routes.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
    private readonly access: UserAccessService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const flag = (key: string) =>
      this.reflector.getAllAndOverride<boolean>(key, [
        context.getHandler(),
        context.getClass(),
      ]) === true;
    const isPublic = flag(IS_PUBLIC_KEY);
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

    const access = await this.access.get(payload.sub);
    // The account was deleted: the token belongs to nobody.
    if (!access) throw new UnauthorizedException('Invalid or expired token');
    if (access.blocked) {
      throw new UnauthorizedException('Account is blocked');
    }
    if (!access.emailVerified && !isPublic && !flag(ALLOW_UNVERIFIED_KEY)) {
      throw new ForbiddenException('Email is not verified');
    }
    req.user = { id: BigInt(payload.sub), role: payload.role };
    return true;
  }
}
