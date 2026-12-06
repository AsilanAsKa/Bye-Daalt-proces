import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtAuthGuard } from './jwt-auth.guard';

const ctx = (req: object) =>
  ({
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => req }),
  }) as unknown as ExecutionContext;

describe('JwtAuthGuard', () => {
  const jwt = {
    verifyAsync: jest.fn().mockResolvedValue({ sub: '7', role: 'USER' }),
  };
  const findUnique = jest.fn();
  const reflector = { getAllAndOverride: jest.fn().mockReturnValue(false) };
  const guard = new JwtAuthGuard(
    jwt as unknown as JwtService,
    reflector as unknown as Reflector,
    { user: { findUnique } } as unknown as PrismaService,
  );
  const req = () =>
    ({ headers: { authorization: 'Bearer t' } }) as {
      headers: object;
      user?: unknown;
    };

  it('lets an active user through and caches the lookup', async () => {
    findUnique.mockResolvedValueOnce({ blockedAt: null });
    const r = req();
    await expect(guard.canActivate(ctx(r))).resolves.toBe(true);
    expect(r.user).toEqual({ id: 7n, role: 'USER' });
    await guard.canActivate(ctx(req()));
    expect(findUnique).toHaveBeenCalledTimes(1);
  });

  it('rejects a blocked user', async () => {
    jwt.verifyAsync.mockResolvedValueOnce({ sub: '8', role: 'USER' });
    findUnique.mockResolvedValueOnce({ blockedAt: new Date() });
    await expect(guard.canActivate(ctx(req()))).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
