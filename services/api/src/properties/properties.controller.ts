import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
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
import { AuthenticatedUser } from '../common/types/authenticated-user.js';
import { CurrentUser, Public, RequirePermissions } from '../common/decorators/access.decorators.js';
import { PERMISSIONS } from '../common/access-control.js';
import { SessionUserService } from '../auth/session-user.service.js';
import { MEDIA_LIMITS } from '../shared/media/file-signature.js';
import { uploadOptions } from '../shared/media/upload.js';
import {
  ApproveDto,
  AvailabilityDto,
  CreatePropertyDto,
  OwnListQueryDto,
  PublicListQueryDto,
  QueueQueryDto,
  ReviewNotesDto,
  SuspendDto,
  UpdatePropertyDto,
  VersionDto,
} from './dto/property.dto.js';
import { PropertyMediaService } from './property-media.service.js';
import { PropertiesService } from './properties.service.js';

const propertyUpload = uploadOptions(MEDIA_LIMITS.videoMaxBytes);

@ApiTags('properties')
@Controller('properties')
export class PropertiesController {
  constructor(
    private readonly properties: PropertiesService,
    private readonly media: PropertyMediaService,
    private readonly sessions: SessionUserService,
  ) {}

  // ---- public discovery ----

  @Public()
  @Get()
  listPublic(@Query() query: PublicListQueryDto) {
    return this.properties.listPublic(query);
  }

  // ---- landlord ----

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.PROPERTY_OWN)
  @Get('mine')
  listOwn(@CurrentUser() user: AuthenticatedUser, @Query() query: OwnListQueryDto) {
    return this.properties.listOwn(user, query);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.PROPERTY_OWN)
  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreatePropertyDto, @Req() req: Request) {
    return this.properties.create(user, dto, req.ip);
  }

  // ---- staff review queue (declared before ':idOrRef' so 'queue' is not read as an id) ----

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.PROPERTY_REVIEW)
  @Get('queue')
  queue(@CurrentUser() user: AuthenticatedUser, @Query() query: QueueQueryDto) {
    return this.properties.staffQueue(user, query);
  }

  // ---- detail: public when approved; owners and staff also see unapproved listings ----

  @Public()
  @Get(':idOrRef')
  async getOne(@Param('idOrRef') idOrRef: string, @Req() req: Request) {
    const viewer = await this.sessions.resolveOptional(req.headers.authorization);
    return this.properties.getForViewer(viewer, idOrRef);
  }

  @ApiBearerAuth()
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdatePropertyDto,
    @Req() req: Request,
  ) {
    return this.properties.update(user, id, dto, req.ip);
  }

  @ApiBearerAuth()
  @Patch(':id/availability')
  availability(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AvailabilityDto,
    @Req() req: Request,
  ) {
    return this.properties.setAvailability(user, id, dto, req.ip);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.PROPERTY_OWN)
  @Post(':id/submit')
  @HttpCode(HttpStatus.OK)
  submit(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: VersionDto,
    @Req() req: Request,
  ) {
    return this.properties.submit(user, id, dto, req.ip);
  }

  // ---- verification workflow (staff) ----

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.PROPERTY_REVIEW)
  @Post(':id/review/start')
  @HttpCode(HttpStatus.OK)
  startReview(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: VersionDto,
    @Req() req: Request,
  ) {
    return this.properties.startReview(user, id, dto, req.ip);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.PROPERTY_REVIEW)
  @Post(':id/review/approve')
  @HttpCode(HttpStatus.OK)
  approve(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ApproveDto,
    @Req() req: Request,
  ) {
    return this.properties.approve(user, id, dto, req.ip);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.PROPERTY_REVIEW)
  @Post(':id/review/request-changes')
  @HttpCode(HttpStatus.OK)
  requestChanges(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ReviewNotesDto,
    @Req() req: Request,
  ) {
    return this.properties.requestChanges(user, id, dto, req.ip);
  }

  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.PROPERTY_REVIEW)
  @Post(':id/review/reject')
  @HttpCode(HttpStatus.OK)
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ReviewNotesDto,
    @Req() req: Request,
  ) {
    return this.properties.reject(user, id, dto, req.ip);
  }

  @ApiBearerAuth()
  @Post(':id/suspend')
  @HttpCode(HttpStatus.OK)
  suspend(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SuspendDto,
    @Req() req: Request,
  ) {
    return this.properties.suspend(user, id, dto, req.ip);
  }

  @ApiBearerAuth()
  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  restore(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SuspendDto,
    @Req() req: Request,
  ) {
    return this.properties.restore(user, id, dto, req.ip);
  }

  @ApiBearerAuth()
  @Get(':id/history')
  history(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.properties.history(user, id);
  }

  // ---- media ----

  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @Post(':id/media')
  @UseInterceptors(FileInterceptor('file', propertyUpload))
  uploadMedia(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Req() req: Request,
  ) {
    return this.media.upload(user, id, file, req.ip);
  }

  @ApiBearerAuth()
  @Delete(':id/media/:mediaId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeMedia(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('mediaId', ParseUUIDPipe) mediaId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<void> {
    await this.media.remove(user, id, mediaId, req.ip);
  }

  @Public()
  @Get(':id/media/:mediaId')
  async streamMedia(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('mediaId', ParseUUIDPipe) mediaId: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const viewer = await this.sessions.resolveOptional(req.headers.authorization);
    const file = await this.media.open(viewer, id, mediaId);
    res.set({
      'Content-Type': file.mimeType,
      'Content-Length': String(file.sizeBytes),
      'Cache-Control': 'private, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(file.stream);
  }
}
