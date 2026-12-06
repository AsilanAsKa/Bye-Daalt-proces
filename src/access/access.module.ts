import { Global, Module } from '@nestjs/common';
import { UserAccessService } from './user-access.service';

/** Global: the app-wide JwtAuthGuard, auth and admin services share one cache. */
@Global()
@Module({
  providers: [UserAccessService],
  exports: [UserAccessService],
})
export class AccessModule {}
