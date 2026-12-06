import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import {
  UserAccess,
  UserAccessService,
} from '../../access/user-access.service';
import { ALLOW_UNVERIFIED_KEY } from '../decorators/allow-unverified.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { JwtAuthGuard } from './jwt-auth.guard';

const ctx = (req: object) =>
  ({
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => req }),
  }) as unknown as ExecutionContext;

const req = () =>
  ({ headers: { authorization: 'Bearer t' } }) as {
    headers: object;
    user?: unknown;
  };

function setup(access: UserAccess | null, flags: string[] = []) {
  const jwt = {
    verifyAsync: jest.fn().mockResolvedValue({ sub: '7', role: 'USER' }),
  };
  const reflector = {
    getAllAndOverride: jest.fn((key: string) => flags.includes(key)),
  };
  return new JwtAuthGuard(
    jwt as unknown as JwtService,
    reflector as unknown as Reflector,
    {
      get: jest.fn().mockResolvedValue(access),
    } as unknown as UserAccessService,
  );
}

const active = { blocked: false, emailVerified: true };

describe('JwtAuthGuard', () => {
  it('lets an active, verified user through', async () => {
    const r = req();
    await expect(setup(active).canActivate(ctx(r))).resolves.toBe(true);
    expect(r.user).toEqual({ id: 7n, role: 'USER' });
  });

  it('rejects a blocked or deleted user', async () => {
    await expect(
      setup({ blocked: true, emailVerified: true }).canActivate(ctx(req())),
    ).rejects.toThrow(UnauthorizedException);
    await expect(setup(null).canActivate(ctx(req()))).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('keeps an unverified user to @AllowUnverified and @Public routes', async () => {
    const unverified = { blocked: false, emailVerified: false };
    await expect(setup(unverified).canActivate(ctx(req()))).rejects.toThrow(
      ForbiddenException,
    );
    await expect(
      setup(unverified, [ALLOW_UNVERIFIED_KEY]).canActivate(ctx(req())),
    ).resolves.toBe(true);
    await expect(
      setup(unverified, [IS_PUBLIC_KEY]).canActivate(ctx(req())),
    ).resolves.toBe(true);
  });
});
