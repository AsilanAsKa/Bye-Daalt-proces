import { Module } from '@nestjs/common';
import { ReviewsModule } from '../reviews/reviews.module';
import { UserStatsService } from './user-stats.service';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [ReviewsModule],
  controllers: [UsersController],
  providers: [UsersService, UserStatsService],
})
export class UsersModule {}
