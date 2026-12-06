import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../common/auth-user';
import { AllowUnverified } from '../common/decorators/allow-unverified.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Action } from '../common/http/route.decorators';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { EmailVerificationService } from './email-verification.service';

/** Needs the token from register / login; works before the email is verified. */
@ApiTags('auth')
@AllowUnverified()
@Controller('auth')
export class EmailVerificationController {
  constructor(private readonly verification: EmailVerificationService) {}

  /** `{ email, verified, resendInSeconds }` */
  @Get('verification')
  status(@CurrentUser() user: AuthUser) {
    return this.verification.status(user.id);
  }

  /** Checks the 6-digit code; returns the updated user. 5 wrong tries → request a new code. */
  @Post('verify-email')
  @Action('Email verified')
  verify(@CurrentUser() user: AuthUser, @Body() dto: VerifyEmailDto) {
    return this.verification.verify(user.id, dto.code);
  }

  /** Emails a new code (valid 10 minutes); at most once a minute. */
  @Post('resend-code')
  @Action('Verification code sent')
  resend(@CurrentUser() user: AuthUser) {
    return this.verification.resend(user.id);
  }
}
