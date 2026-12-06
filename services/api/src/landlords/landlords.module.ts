import { Module } from '@nestjs/common';
import { RentersModule } from '../renters/renters.module.js';
import { ViewingsModule } from '../viewings/viewings.module.js';
import { LandlordApplicationsController } from './landlord-applications.controller.js';
import { LandlordsController } from './landlords.controller.js';

@Module({
  imports: [RentersModule, ViewingsModule],
  controllers: [LandlordsController, LandlordApplicationsController],
})
export class LandlordsModule {}
