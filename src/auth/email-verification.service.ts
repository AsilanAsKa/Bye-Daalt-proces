import { createHash, randomInt, timingSafeEqual } from 'crypto';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { UserAccessService } from '../access/user-access.service';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';

export const CODE_TTL_SECONDS = 10 * 60;
export const RESEND_COOLDOWN_SECONDS = 60;
export const MAX_ATTEMPTS = 5;

interface Target {
  id: bigint;
  email: string;
  fullName: string;
  emailVerifiedAt: Date | null;
}

/** SHA-256 of the code bound to the user, so equal codes of two users differ. */
export const hashCode = (userId: bigint, code: string) =>
  createHash('sha256').update(`${userId}:${code}`).digest('hex');

const secondsLeft = (from: Date, seconds: number) =>
  Math.max(0, Math.ceil((from.getTime() + seconds * 1000 - Date.now()) / 1000));

/** Use case: Имэйл баталгаажуулах — a 6-digit code is emailed, valid for 10 minutes. */
@Injectable()
export class EmailVerificationService {
  private readonly logger = new Logger(EmailVerificationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly access: UserAccessService,
  ) {}

  async status(userId: bigint) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { email: true, emailVerifiedAt: true, emailOtp: true },
    });
    return {
      email: user.email,
      verified: user.emailVerifiedAt !== null,
      resendInSeconds: user.emailOtp
        ? secondsLeft(user.emailOtp.sentAt, RESEND_COOLDOWN_SECONDS)
        : 0,
    };
  }

  /** `POST /auth/resend-code`: a new code, at most once a minute. */
  async resend(userId: bigint) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    if (user.emailVerifiedAt) {
      throw new BadRequestException('Email is already verified');
    }
    const otp = await this.prisma.emailOtp.findUnique({ where: { userId } });
    const wait = otp ? secondsLeft(otp.sentAt, RESEND_COOLDOWN_SECONDS) : 0;
    if (wait > 0) {
      throw new BadRequestException(
        `Please wait ${wait} seconds before requesting a new code`,
      );
    }
    await this.send(user);
    return this.sentInfo(user.email);
  }

  /**
   * After register / login of an unverified user: sends a code unless a usable one
   * was sent recently. Never throws, so register and login keep working without mail.
   */
  async sendIfNeeded(user: Target): Promise<void> {
    if (user.emailVerifiedAt) return;
    try {
      const otp = await this.prisma.emailOtp.findUnique({
        where: { userId: user.id },
      });
      const usable =
        otp && otp.expiresAt > new Date() && otp.attempts < MAX_ATTEMPTS;
      if (usable && secondsLeft(otp.sentAt, RESEND_COOLDOWN_SECONDS) > 0) {
        return;
      }
      await this.send(user);
    } catch (err) {
      this.logger.warn(
        `Verification email to user ${user.id} not sent: ${(err as Error).message}`,
      );
    }
  }

  /** `POST /auth/verify-email` */
  async verify(userId: bigint, code: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    if (user.emailVerifiedAt) return user;

    const otp = await this.prisma.emailOtp.findUnique({ where: { userId } });
    if (!otp || otp.expiresAt <= new Date()) {
      throw new BadRequestException('Invalid or expired code');
    }
    if (otp.attempts >= MAX_ATTEMPTS) {
      throw new BadRequestException('Too many attempts, request a new code');
    }
    const ok = timingSafeEqual(
      Buffer.from(otp.codeHash, 'hex'),
      Buffer.from(hashCode(userId, code), 'hex'),
    );
    if (!ok) {
      await this.prisma.emailOtp.update({
        where: { userId },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException('Invalid or expired code');
    }

    const [verified] = await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { emailVerifiedAt: new Date() },
      }),
      this.prisma.emailOtp.delete({ where: { userId } }),
    ]);
    this.access.invalidate(userId);
    return verified;
  }

  private sentInfo(email: string) {
    return {
      email,
      expiresInSeconds: CODE_TTL_SECONDS,
      resendInSeconds: RESEND_COOLDOWN_SECONDS,
    };
  }

  private async send(user: Target) {
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const data = {
      codeHash: hashCode(user.id, code),
      expiresAt: new Date(Date.now() + CODE_TTL_SECONDS * 1000),
      attempts: 0,
      sentAt: new Date(),
    };
    await this.prisma.emailOtp.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...data },
      update: data,
    });
    try {
      await this.mail.send(verificationEmail(user.email, user.fullName, code));
    } catch (err) {
      // Let the user retry at once instead of waiting out the cooldown.
      await this.prisma.emailOtp.delete({ where: { userId: user.id } });
      throw err;
    }
  }
}

function verificationEmail(to: string, name: string, code: string) {
  const minutes = CODE_TTL_SECONDS / 60;
  const safeName = name.replace(/[<>&"]/g, '');
  return {
    to,
    subject: `Баталгаажуулах код: ${code}`,
    text:
      `Сайн байна уу, ${name}!\n\n` +
      `Таны имэйл баталгаажуулах код: ${code}\n` +
      `Код ${minutes} минутын дараа хүчингүй болно.\n\n` +
      `Хэрэв та бүртгүүлээгүй бол энэ имэйлийг үл тоомсорлоно уу.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#0f172a">
  <h2 style="margin:0 0 12px">Имэйлээ баталгаажуулна уу</h2>
  <p>Сайн байна уу, ${safeName}!</p>
  <p>Таны баталгаажуулах код:</p>
  <p style="font-size:32px;font-weight:700;letter-spacing:8px;background:#f1f5f9;padding:16px;text-align:center;border-radius:10px">${code}</p>
  <p style="color:#64748b;font-size:14px">Код ${minutes} минутын дараа хүчингүй болно. Хэрэв та бүртгүүлээгүй бол энэ имэйлийг үл тоомсорлоно уу.</p>
</div>`,
  };
}
