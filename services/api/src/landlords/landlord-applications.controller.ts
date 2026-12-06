import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, RequirePermissions } from '../common/decorators/access.decorators.js';
import { PERMISSIONS } from '../common/access-control.js';
import type { AuthenticatedUser } from '../common/types/authenticated-user.js';
import { ActivityService } from '../renters/activity.service.js';
import { PaginationQueryDto } from '../shared/pagination/pagination.js';

@ApiTags('landlords')
@ApiBearerAuth()
@Controller('landlords/me/applications')
export class LandlordApplicationsController {
  constructor(private readonly activity: ActivityService) {}

  /** Applications for the landlord's homes that the team has passed on. Renter details are a summary only. */
  @Get()
  @RequirePermissions(PERMISSIONS.LANDLORD_PROFILE)
  list(@CurrentUser() user: AuthenticatedUser, @Query() q: PaginationQueryDto) {
    return this.activity.forLandlord(user, q);
  }
}
