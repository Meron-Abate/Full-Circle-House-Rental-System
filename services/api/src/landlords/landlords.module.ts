import { Module } from '@nestjs/common';
import { RentersModule } from '../renters/renters.module';
import { ViewingsModule } from '../viewings/viewings.module';
import { LandlordApplicationsController } from './landlord-applications.controller';
import { LandlordsController } from './landlords.controller';

@Module({
  imports: [RentersModule, ViewingsModule],
  controllers: [LandlordsController, LandlordApplicationsController],
})
export class LandlordsModule {}
