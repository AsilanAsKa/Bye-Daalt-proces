import { BadRequestException } from '@nestjs/common';
import { UserAccessService } from '../access/user-access.service';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  EmailVerificationService,
  hashCode,
  MAX_ATTEMPTS,
} from './email-verification.service';

const user = {
  id: 5n,
  email: 'a@b.mn',
  fullName: 'Бат',
  emailVerifiedAt: null,
};

function setup(otp: object | null) {
  const prisma = {
    user: {
      findUniqueOrThrow: jest.fn().mockResolvedValue(user),
      update: jest
        .fn()
        .mockResolvedValue({ ...user, emailVerifiedAt: new Date() }),
    },
    emailOtp: {
      findUnique: jest.fn().mockResolvedValue(otp),
      update: jest.fn(),
      upsert: jest.fn(),
      delete: jest.fn(),
    },
    $transaction: jest.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
  };
  const mail = { send: jest.fn().mockResolvedValue(undefined) };
  const access = { invalidate: jest.fn() };
  const service = new EmailVerificationService(
    prisma as unknown as PrismaService,
    mail as unknown as MailService,
    access as unknown as UserAccessService,
  );
  return { service, prisma, mail, access };
}

const future = () => new Date(Date.now() + 60_000);

describe('EmailVerificationService', () => {
  it('verifies the right code and clears the access cache', async () => {
    const { service, prisma, access } = setup({
      codeHash: hashCode(5n, '123456'),
      expiresAt: future(),
      attempts: 0,
    });
    const res = await service.verify(5n, '123456');
    expect(res.emailVerifiedAt).toBeInstanceOf(Date);
    expect(prisma.emailOtp.delete).toHaveBeenCalled();
    expect(access.invalidate).toHaveBeenCalledWith(5n);
  });

  it('counts a wrong code as an attempt', async () => {
    const { service, prisma } = setup({
      codeHash: hashCode(5n, '123456'),
      expiresAt: future(),
      attempts: 0,
    });
    await expect(service.verify(5n, '000000')).rejects.toThrow(
      'Invalid or expired code',
    );
    expect(prisma.emailOtp.update).toHaveBeenCalled();
  });

  it('refuses expired codes and too many attempts', async () => {
    await expect(
      setup({
        codeHash: hashCode(5n, '1'),
        expiresAt: new Date(0),
        attempts: 0,
      }).service.verify(5n, '123456'),
    ).rejects.toThrow('Invalid or expired code');
    await expect(
      setup({
        codeHash: hashCode(5n, '123456'),
        expiresAt: future(),
        attempts: MAX_ATTEMPTS,
      }).service.verify(5n, '123456'),
    ).rejects.toThrow('Too many attempts');
  });

  it('enforces the resend cooldown', async () => {
    const { service } = setup({
      sentAt: new Date(),
      expiresAt: future(),
      attempts: 0,
    });
    await expect(service.resend(5n)).rejects.toThrow(BadRequestException);
  });

  it('emails a 6-digit code and stores only its hash', async () => {
    const { service, prisma, mail } = setup(null);
    await service.resend(5n);
    const [[sent]] = mail.send.mock.calls as [[{ subject: string }]];
    const code = /(\d{6})/.exec(sent.subject)![1];
    const [[stored]] = prisma.emailOtp.upsert.mock.calls as [
      [{ create: { codeHash: string } }],
    ];
    expect(stored.create.codeHash).toBe(hashCode(5n, code));
  });

  it('sendIfNeeded never throws when mail fails', async () => {
    const { service, mail, prisma } = setup(null);
    mail.send.mockRejectedValue(new Error('down'));
    await expect(service.sendIfNeeded(user)).resolves.toBeUndefined();
    expect(prisma.emailOtp.delete).toHaveBeenCalled();
  });
});
