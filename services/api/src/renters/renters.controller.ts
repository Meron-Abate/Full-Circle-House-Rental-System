import {
  Body,
  Controller,
  DefaultValuePipe,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { CurrentUser, RequirePermissions } from '../common/decorators/access.decorators.js';
import { PERMISSIONS } from '../common/access-control.js';
import type { AuthenticatedUser } from '../common/types/authenticated-user.js';
import { DOCUMENT_MAX_BYTES } from '../shared/media/file-signature.js';
import { uploadOptions } from '../shared/media/upload.js';
import { PrismaService } from '../shared/prisma/prisma.service.js';
import { PaginationQueryDto } from '../shared/pagination/pagination.js';
import { ActivityService } from './activity.service.js';
import { PassportService } from './passport.service.js';
import { DocumentUploadDto, NoteDto, RenterPreferencesDto, UpdateRenterProfileDto } from './dto/renter.dto.js';

@ApiTags('renters')
@ApiBearerAuth()
@Controller('renters/me')
export class RentersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passport: PassportService,
    private readonly activity: ActivityService,
  ) {}

  // ---- profile and passport -------------------------------------------------

  @Get()
  @RequirePermissions(PERMISSIONS.RENTER_PROFILE)
  profile(@CurrentUser() user: AuthenticatedUser) {
    return this.passport.getProfile(user.id);
  }

  @Patch()
  @RequirePermissions(PERMISSIONS.RENTER_PROFILE)
  updateProfile(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateRenterProfileDto) {
    return this.passport.updateProfile(user.id, dto);
  }

  @Get('passport')
  @RequirePermissions(PERMISSIONS.RENTER_PROFILE)
  passportSummary(@CurrentUser() user: AuthenticatedUser) {
    return this.passport.passport(user.id);
  }

  @Get('preferences')
  @RequirePermissions(PERMISSIONS.RENTER_PROFILE)
  preferences(@CurrentUser() user: AuthenticatedUser) {
    return this.passport.getPreferences(user.id);
  }

  /** Replaces the whole preference set (PUT semantics). */
  @Put('preferences')
  @RequirePermissions(PERMISSIONS.RENTER_PROFILE)
  replacePreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RenterPreferencesDto,
    @Req() req: Request,
  ) {
    return this.passport.putPreferences(user, dto, req.ip);
  }

  @Get('matches')
  @RequirePermissions(PERMISSIONS.RENTER_PROFILE)
  matches(
    @CurrentUser() user: AuthenticatedUser,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
  ) {
    return this.passport.matches(user, Math.min(Math.max(limit, 1), 50));
  }

  // ---- documents ------------------------------------------------------------

  @Get('documents')
  @RequirePermissions(PERMISSIONS.RENTER_ACTIVITY)
  documents(@CurrentUser() user: AuthenticatedUser) {
    return this.passport.listDocuments(user.id);
  }

  @Post('documents')
  @RequirePermissions(PERMISSIONS.RENTER_ACTIVITY)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', uploadOptions(DOCUMENT_MAX_BYTES)))
  uploadDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: DocumentUploadDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Req() req: Request,
  ) {
    return this.passport.uploadDocument(user, dto.kind, file, req.ip);
  }

  @Get('documents/:id/file')
  @RequirePermissions(PERMISSIONS.RENTER_ACTIVITY)
  async documentFile(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    return serveDocument(this.passport, user, id, res);
  }

  @Delete('documents/:id')
  @RequirePermissions(PERMISSIONS.RENTER_ACTIVITY)
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<void> {
    await this.passport.deleteDocument(user, id, req.ip);
  }

  // ---- saved, enquiries, applications --------------------------------------

  @Get('saved')
  @RequirePermissions(PERMISSIONS.RENTER_ACTIVITY)
  saved(@CurrentUser() user: AuthenticatedUser, @Query() q: PaginationQueryDto) {
    return this.activity.listSaved(user, q);
  }

  @Get('inquiries')
  @RequirePermissions(PERMISSIONS.RENTER_ACTIVITY)
  inquiries(@CurrentUser() user: AuthenticatedUser, @Query() q: PaginationQueryDto) {
    return this.activity.myInquiries(user, q);
  }

  @Get('applications')
  @RequirePermissions(PERMISSIONS.RENTER_ACTIVITY)
  applications(@CurrentUser() user: AuthenticatedUser, @Query() q: PaginationQueryDto) {
    return this.activity.myApplications(user, q);
  }

  @Get('applications/:id')
  @RequirePermissions(PERMISSIONS.RENTER_ACTIVITY)
  application(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.activity.myApplication(user, id);
  }

  @Post('applications/:id/withdraw')
  @RequirePermissions(PERMISSIONS.RENTER_ACTIVITY)
  @HttpCode(HttpStatus.OK)
  withdraw(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: NoteDto,
    @Req() req: Request,
  ) {
    return this.activity.withdraw(user, id, dto, req.ip);
  }

  @Post('applications/:id/respond')
  @RequirePermissions(PERMISSIONS.RENTER_ACTIVITY)
  @HttpCode(HttpStatus.OK)
  respond(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: NoteDto,
    @Req() req: Request,
  ) {
    return this.activity.respond(user, id, dto, req.ip);
  }
}

/** Shared by the renter and staff endpoints: streams a private document after the access check in the service. */
export async function serveDocument(
  passport: PassportService,
  viewer: AuthenticatedUser,
  id: string,
  res: Response,
): Promise<StreamableFile> {
  const file = await passport.openDocument(viewer, id);
  res.set({
    'Content-Type': file.mimeType,
    'Content-Length': String(file.sizeBytes),
    'Content-Disposition': `inline; filename="${file.name}"`,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  return new StreamableFile(file.stream);
}
