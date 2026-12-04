import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { DistrictStatsQueryDto } from './dto/district-stats-query.dto';
import { StatsService } from './stats.service';

@ApiTags('stats')
@Controller('stats')
export class StatsController {
  constructor(private readonly stats: StatsService) {}

  @Public()
  @Get('districts')
  @ApiOperation({
    summary:
      'Per district: ACTIVE listing count and price per m² (avg/min/max, whole MNT). Cached 5 min.',
  })
  findDistrictStats(@Query() query: DistrictStatsQueryDto) {
    return this.stats.districtStats(query.listingType, query.propertyType);
  }
}
