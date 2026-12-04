import { Module } from '@nestjs/common';
import { StatsModule } from '../stats/stats.module';
import { ListingPhotosController } from './listing-photos.controller';
import { ListingCompareService } from './listing-compare.service';
import { ListingPhotosService } from './listing-photos.service';
import { ListingSearchService } from './listing-search.service';
import { ListingsController } from './listings.controller';
import { ListingsService } from './listings.service';

@Module({
  imports: [StatsModule],
  controllers: [ListingsController, ListingPhotosController],
  providers: [
    ListingsService,
    ListingSearchService,
    ListingCompareService,
    ListingPhotosService,
  ],
})
export class ListingsModule {}
