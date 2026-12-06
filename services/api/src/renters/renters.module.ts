import { Module } from '@nestjs/common';
import { PropertiesModule } from '../properties/properties.module.js';
import { ActivityService } from './activity.service.js';
import { PassportService } from './passport.service.js';
import { RenterActionsController } from './renter-actions.controller.js';
import { RentersController } from './renters.controller.js';
import { StaffRentersController } from './staff-renters.controller.js';

@Module({
  imports: [PropertiesModule],
  controllers: [RentersController, RenterActionsController, StaffRentersController],
  providers: [PassportService, ActivityService],
  exports: [PassportService, ActivityService],
})
export class RentersModule {}
