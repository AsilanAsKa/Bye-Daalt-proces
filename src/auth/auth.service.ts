import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { User } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { JwtPayload } from '../common/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { EmailVerificationService } from './email-verification.service';

export const BCRYPT_ROUNDS = 10;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly verification: EmailVerificationService,
  ) {}

  async register(dto: RegisterDto) {
    const exists = await this.prisma.user.findUnique({
      where: { email: dto.email },
      select: { id: true },
    });
    if (exists) throw new ConflictException('Email is already registered');

    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        passwordHash: await bcrypt.hash(dto.password, BCRYPT_ROUNDS),
        fullName: dto.fullName,
        phone: dto.phone,
      },
    });
    // The token works only for /auth/* and GET /users/me until the emailed code is entered.
    await this.verification.sendIfNeeded(user);
    return this.issueToken(user);
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      omit: { passwordHash: false },
    });
    if (!user || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid email or password');
    }
    if (user.blockedAt) throw new ForbiddenException('Account is blocked');
    const { passwordHash, ...safe } = user;
    await this.verification.sendIfNeeded(safe);
    return this.issueToken(safe);
  }

  private async issueToken(user: Omit<User, 'passwordHash'>) {
    const payload: JwtPayload = { sub: user.id.toString(), role: user.role };
    return { accessToken: await this.jwt.signAsync(payload), user };
  }
}
