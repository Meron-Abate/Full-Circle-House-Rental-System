import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { CurrentUser, RequirePermissions } from '../common/decorators/access.decorators.js';
import { PERMISSIONS } from '../common/access-control.js';
import type { AuthenticatedUser } from '../common/types/authenticated-user.js';
import { ActivityService } from './activity.service.js';
import { PassportService } from './passport.service.js';
import { serveDocument } from './renters.controller.js';
import {
  ApplicationQueueQueryDto,
  DocumentDecisionDto,
  DocumentQueueQueryDto,
  InquiryQueueQueryDto,
  StaffApplicationDto,
  StaffInquiryDto,
} from './dto/renter.dto.js';

/** Staff endpoints for renter enquiries, applications and documents. Each route checks its own permission. */
@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin')
export class StaffRentersController {
  constructor(
    private readonly activity: ActivityService,
    private readonly passport: PassportService,
  ) {}

  @Get('inquiries')
  @RequirePermissions(PERMISSIONS.INQUIRY_MANAGE)
  inquiries(@CurrentUser() user: AuthenticatedUser, @Query() q: InquiryQueueQueryDto) {
    return this.activity.staffInquiries(user, q);
  }

  @Patch('inquiries/:id')
  @RequirePermissions(PERMISSIONS.INQUIRY_MANAGE)
  updateInquiry(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: StaffInquiryDto,
    @Req() req: Request,
  ) {
    return this.activity.updateInquiry(user, id, dto, req.ip);
  }

  @Get('applications')
  @RequirePermissions(PERMISSIONS.APPLICATION_REVIEW)
  applications(@CurrentUser() user: AuthenticatedUser, @Query() q: ApplicationQueueQueryDto) {
    return this.activity.staffApplications(user, q);
  }

  @Get('applications/:id')
  @RequirePermissions(PERMISSIONS.APPLICATION_REVIEW)
  application(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.activity.staffApplication(user, id);
  }

  @Post('applications/:id/transition')
  @RequirePermissions(PERMISSIONS.APPLICATION_REVIEW)
  transition(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: StaffApplicationDto,
    @Req() req: Request,
  ) {
    return this.activity.staffTransition(user, id, dto, req.ip);
  }

  @Get('renter-documents')
  @RequirePermissions(PERMISSIONS.DOCUMENT_REVIEW)
  documents(@Query() q: DocumentQueueQueryDto) {
    return this.passport.documentQueue(q);
  }

  @Get('renter-documents/:id/file')
  @RequirePermissions(PERMISSIONS.DOCUMENT_REVIEW)
  async documentFile(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    return serveDocument(this.passport, user, id, res);
  }

  @Post('renter-documents/:id/decision')
  @RequirePermissions(PERMISSIONS.DOCUMENT_REVIEW)
  decide(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: DocumentDecisionDto,
    @Req() req: Request,
  ) {
    return this.passport.decideDocument(user, id, dto, req.ip);
  }
}
