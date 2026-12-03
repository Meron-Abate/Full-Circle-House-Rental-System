import { Module } from '@nestjs/common';
import { PropertiesModule } from '../properties/properties.module';
import { ActivityService } from './activity.service';
import { PassportService } from './passport.service';
import { RenterActionsController } from './renter-actions.controller';
import { RentersController } from './renters.controller';
import { StaffRentersController } from './staff-renters.controller';

@Module({
  imports: [PropertiesModule],
  controllers: [RentersController, RenterActionsController, StaffRentersController],
  providers: [PassportService, ActivityService],
  exports: [PassportService, ActivityService],
})
export class RentersModule {}
