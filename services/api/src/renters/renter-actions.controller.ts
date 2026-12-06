import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser, RequirePermissions } from '../common/decorators/access.decorators.js';
import { PERMISSIONS } from '../common/access-control.js';
import type { AuthenticatedUser } from '../common/types/authenticated-user.js';
import { ActivityService } from './activity.service.js';
import { InquiryDto, MessageDto } from './dto/renter.dto.js';

/** Renter actions on a single listing: save, enquire, apply. */
@ApiTags('renters')
@ApiBearerAuth()
@Controller('properties/:id')
export class RenterActionsController {
  constructor(private readonly activity: ActivityService) {}

  @Post('save')
  @RequirePermissions(PERMISSIONS.RENTER_ACTIVITY)
  @HttpCode(HttpStatus.OK)
  save(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.activity.save(user, id);
  }

  @Delete('save')
  @RequirePermissions(PERMISSIONS.RENTER_ACTIVITY)
  @HttpCode(HttpStatus.NO_CONTENT)
  async unsave(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    await this.activity.unsave(user, id);
  }

  @Post('inquiries')
  @RequirePermissions(PERMISSIONS.RENTER_ACTIVITY)
  create(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: InquiryDto,
    @Req() req: Request,
  ) {
    return this.activity.createInquiry(user, id, dto, req.ip);
  }

  @Post('applications')
  @RequirePermissions(PERMISSIONS.RENTER_ACTIVITY)
  apply(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: MessageDto,
    @Req() req: Request,
  ) {
    return this.activity.apply(user, id, dto, req.ip);
  }
}
