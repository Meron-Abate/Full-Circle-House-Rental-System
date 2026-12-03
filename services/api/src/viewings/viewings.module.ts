import { Module } from '@nestjs/common';
import {
  LandlordViewingsController,
  RenterViewingsController,
  StaffViewingsController,
} from './viewings.controllers';
import { ViewingsService } from './viewings.service';

@Module({
  controllers: [RenterViewingsController, LandlordViewingsController, StaffViewingsController],
  providers: [ViewingsService],
  exports: [ViewingsService],
})
export class ViewingsModule {}
