import { Module } from '@nestjs/common';
import {
  LandlordViewingsController,
  RenterViewingsController,
  StaffViewingsController,
} from './viewings.controllers.js';
import { ViewingsService } from './viewings.service.js';

@Module({
  controllers: [RenterViewingsController, LandlordViewingsController, StaffViewingsController],
  providers: [ViewingsService],
  exports: [ViewingsService],
})
export class ViewingsModule {}
