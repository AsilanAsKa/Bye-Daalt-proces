import { Controller, Get, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import type { AuthUser } from '../common/auth-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Action, IdParam } from '../common/http/route.decorators';
import { AdminService } from './admin.service';
import {
  AdminListingsQueryDto,
  AdminReviewsQueryDto,
  AdminUsersQueryDto,
} from './dto/admin-query.dto';

/** ADMIN only. To hide a listing use `PATCH /listings/:id/status` with `INACTIVE`. */
@ApiTags('admin')
@Roles(UserRole.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('stats')
  @ApiOperation({
    summary:
      'Counts: users, blocked users, listings by status, reviews, hidden reviews',
  })
  stats() {
    return this.admin.stats();
  }

  @Get('users')
  users(@Query() query: AdminUsersQueryDto) {
    return this.admin.users(query);
  }

  @Post('users/:id/block')
  @Action('User blocked')
  @ApiOperation({
    summary: 'The user can no longer log in; existing tokens stop working',
  })
  block(@CurrentUser() admin: AuthUser, @IdParam() id: bigint) {
    return this.admin.setBlocked(admin, id, true);
  }

  @Post('users/:id/unblock')
  @Action('User unblocked')
  unblock(@CurrentUser() admin: AuthUser, @IdParam() id: bigint) {
    return this.admin.setBlocked(admin, id, false);
  }

  @Get('reviews')
  reviews(@Query() query: AdminReviewsQueryDto) {
    return this.admin.reviews(query);
  }

  @Post('reviews/:id/hide')
  @Action('Review hidden')
  @ApiOperation({
    summary: 'Hidden reviews leave profiles and rating averages',
  })
  hide(@IdParam() id: bigint) {
    return this.admin.setHidden(id, true);
  }

  @Post('reviews/:id/unhide')
  @Action('Review restored')
  unhide(@IdParam() id: bigint) {
    return this.admin.setHidden(id, false);
  }

  @Get('listings')
  @ApiOperation({ summary: 'All listings in every status, newest first' })
  listings(@Query() query: AdminListingsQueryDto) {
    return this.admin.listings(query);
  }
}
