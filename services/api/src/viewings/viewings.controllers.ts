import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser, RequirePermissions } from '../common/decorators/access.decorators.js';
import { PERMISSIONS } from '../common/access-control.js';
import type { AuthenticatedUser } from '../common/types/authenticated-user.js';
import { PaginationQueryDto } from '../shared/pagination/pagination.js';
import { NoteDto } from '../renters/dto/renter.dto.js';
import {
  FeedbackDto,
  OutcomeDto,
  ProposeViewingDto,
  ReasonDto,
  RequestViewingDto,
  RespondViewingDto,
  ViewingQueueQueryDto,
} from './dto/viewing.dto.js';
import { ViewingsService } from './viewings.service.js';

/** Renter side: request a viewing, see their viewings, cancel, and give feedback. */
@ApiTags('viewings')
@ApiBearerAuth()
@Controller()
export class RenterViewingsController {
  constructor(private readonly viewings: ViewingsService) {}

  @Post('properties/:id/viewings')
  @RequirePermissions(PERMISSIONS.RENTER_ACTIVITY)
  request(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RequestViewingDto,
    @Req() req: Request,
  ) {
    return this.viewings.request(user, id, dto, req.ip);
  }

  @Get('renters/me/viewings')
  @RequirePermissions(PERMISSIONS.RENTER_ACTIVITY)
  mine(@CurrentUser() user: AuthenticatedUser, @Query() q: PaginationQueryDto) {
    return this.viewings.mine(user, q);
  }

  @Post('renters/me/viewings/:id/cancel')
  @RequirePermissions(PERMISSIONS.RENTER_ACTIVITY)
  @HttpCode(HttpStatus.OK)
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: NoteDto,
    @Req() req: Request,
  ) {
    return this.viewings.renterCancel(user, id, dto, req.ip);
  }

  @Post('renters/me/viewings/:id/feedback')
  @RequirePermissions(PERMISSIONS.RENTER_ACTIVITY)
  @HttpCode(HttpStatus.OK)
  feedback(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: FeedbackDto,
    @Req() req: Request,
  ) {
    return this.viewings.feedback(user, id, dto, req.ip);
  }
}

/** Landlord side: see viewings for their homes, and accept or decline proposed times. */
@ApiTags('landlords')
@ApiBearerAuth()
@Controller('landlords/me/viewings')
export class LandlordViewingsController {
  constructor(private readonly viewings: ViewingsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.VIEWING_RESPOND)
  list(@CurrentUser() user: AuthenticatedUser, @Query() q: PaginationQueryDto) {
    return this.viewings.forLandlord(user, q);
  }

  @Post(':id/respond')
  @RequirePermissions(PERMISSIONS.VIEWING_RESPOND)
  @HttpCode(HttpStatus.OK)
  respond(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RespondViewingDto,
    @Req() req: Request,
  ) {
    return this.viewings.landlordRespond(user, id, dto, req.ip);
  }
}

/** Team side: schedule viewings and record what happened. */
@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin/viewings')
export class StaffViewingsController {
  constructor(private readonly viewings: ViewingsService) {}

  @Get()
  queue(@CurrentUser() user: AuthenticatedUser, @Query() q: ViewingQueueQueryDto) {
    return this.viewings.queue(user, q);
  }

  @Post(':id/propose')
  @HttpCode(HttpStatus.OK)
  propose(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ProposeViewingDto,
    @Req() req: Request,
  ) {
    return this.viewings.propose(user, id, dto, req.ip);
  }

  @Post(':id/complete')
  @HttpCode(HttpStatus.OK)
  complete(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: OutcomeDto,
    @Req() req: Request,
  ) {
    return this.viewings.complete(user, id, dto, req.ip);
  }

  @Post(':id/no-show')
  @HttpCode(HttpStatus.OK)
  noShow(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: NoteDto,
    @Req() req: Request,
  ) {
    return this.viewings.noShow(user, id, dto, req.ip);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ReasonDto,
    @Req() req: Request,
  ) {
    return this.viewings.teamCancel(user, id, dto, req.ip);
  }
}
