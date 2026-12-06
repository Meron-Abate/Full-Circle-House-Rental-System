import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
  DefaultValuePipe,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { CurrentUser, RequirePermissions } from '../common/decorators/access.decorators.js';
import { PERMISSIONS } from '../common/access-control.js';
import type { AuthenticatedUser } from '../common/types/authenticated-user.js';
import { DOCUMENT_MAX_BYTES } from '../shared/media/file-signature.js';
import { uploadOptions } from '../shared/media/upload.js';
import { AgreementsService } from './agreements.service.js';
import {
  AttachmentKindDto,
  CancelAgreementDto,
  HandoverDto,
  NegotiationMessageDto,
  OfferDto,
  OfferResponseDto,
  PaymentDto,
  TermsDto,
  TypedNameDto,
} from './dto/agreement.dto.js';

@ApiTags('negotiation')
@ApiBearerAuth()
@Controller('negotiations/:applicationId')
export class NegotiationsController {
  constructor(private readonly agreements: AgreementsService) {}

  /** The thread for an application: messages and offers. Landlord, renter and team may read it. */
  @Get()
  thread(
    @Param('applicationId', ParseUUIDPipe) applicationId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.agreements.negotiation(user, applicationId);
  }

  @Post('messages')
  @RequirePermissions(PERMISSIONS.AGREEMENT_PARTICIPATE)
  message(
    @Param('applicationId', ParseUUIDPipe) applicationId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: NegotiationMessageDto,
    @Req() req: Request,
  ) {
    return this.agreements.postMessage(user, applicationId, dto, req.ip);
  }

  @Post('offers')
  @RequirePermissions(PERMISSIONS.AGREEMENT_PARTICIPATE)
  offer(
    @Param('applicationId', ParseUUIDPipe) applicationId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: OfferDto,
    @Req() req: Request,
  ) {
    return this.agreements.postOffer(user, applicationId, dto, req.ip);
  }

  @Post('offers/:entryId/respond')
  @RequirePermissions(PERMISSIONS.AGREEMENT_PARTICIPATE)
  @HttpCode(HttpStatus.OK)
  respond(
    @Param('applicationId', ParseUUIDPipe) applicationId: string,
    @Param('entryId', ParseUUIDPipe) entryId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: OfferResponseDto,
    @Req() req: Request,
  ) {
    return this.agreements.respondToOffer(user, applicationId, entryId, dto, req.ip);
  }
}

@ApiTags('agreements')
@ApiBearerAuth()
@Controller('agreements')
export class AgreementsController {
  constructor(private readonly agreements: AgreementsService) {}

  @Get('mine')
  @RequirePermissions(PERMISSIONS.AGREEMENT_PARTICIPATE)
  mine(@CurrentUser() user: AuthenticatedUser) {
    return this.agreements.mine(user);
  }

  @Post('from-application/:applicationId')
  @RequirePermissions(PERMISSIONS.AGREEMENT_MANAGE)
  create(
    @Param('applicationId', ParseUUIDPipe) applicationId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.agreements.createFromApplication(user, applicationId, req.ip);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.agreements.getAgreement(user, id);
  }

  @Put(':id/terms')
  @RequirePermissions(PERMISSIONS.AGREEMENT_MANAGE)
  terms(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: TermsDto,
    @Req() req: Request,
  ) {
    return this.agreements.updateTerms(user, id, dto, req.ip);
  }

  @Post(':id/submit')
  @RequirePermissions(PERMISSIONS.AGREEMENT_MANAGE)
  @HttpCode(HttpStatus.OK)
  submit(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.agreements.submit(user, id, req.ip);
  }

  @Post(':id/approve')
  @RequirePermissions(PERMISSIONS.AGREEMENT_PARTICIPATE)
  @HttpCode(HttpStatus.OK)
  approve(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.agreements.approve(user, id, req.ip);
  }

  @Post(':id/sign')
  @HttpCode(HttpStatus.OK)
  sign(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: TypedNameDto,
    @Req() req: Request,
  ) {
    return this.agreements.sign(user, id, dto, req.ip);
  }

  @Post(':id/handover')
  @RequirePermissions(PERMISSIONS.AGREEMENT_MANAGE)
  handover(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: HandoverDto,
    @Req() req: Request,
  ) {
    return this.agreements.recordHandover(user, id, dto, req.ip);
  }

  @Post(':id/handover/confirm')
  @RequirePermissions(PERMISSIONS.AGREEMENT_PARTICIPATE)
  @HttpCode(HttpStatus.OK)
  confirmHandover(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.agreements.confirmHandover(user, id, req.ip);
  }

  @Post(':id/cancel')
  @RequirePermissions(PERMISSIONS.AGREEMENT_MANAGE)
  @HttpCode(HttpStatus.OK)
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CancelAgreementDto,
    @Req() req: Request,
  ) {
    return this.agreements.cancel(user, id, dto, req.ip);
  }

  @Post(':id/payments')
  @HttpCode(HttpStatus.CREATED)
  payment(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: PaymentDto,
    @Req() req: Request,
  ) {
    return this.agreements.recordPayment(user, id, dto, req.ip);
  }

  /**
   * The agreement text for one version. Sent with a sandbox policy, so the HTML cannot run scripts
   * or load anything, even if a value somehow contained markup.
   */
  @Get(':id/document')
  async document(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Query('version', new DefaultValuePipe(0), ParseIntPipe) version: number,
    @Res({ passthrough: true }) res: Response,
  ): Promise<string> {
    const html = await this.agreements.document(user, id, version || undefined);
    res.set({
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    });
    return html;
  }

  @Post(':id/attachments')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', uploadOptions(DOCUMENT_MAX_BYTES)))
  attach(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AttachmentKindDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Req() req: Request,
  ) {
    return this.agreements.uploadAttachment(user, id, dto.kind, file, req.ip);
  }

  @Get(':id/attachments/:attachmentId/file')
  async attachmentFile(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const file = await this.agreements.openAttachment(user, id, attachmentId);
    res.set({
      'Content-Type': file.mimeType,
      'Content-Length': String(file.sizeBytes),
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(file.stream);
  }
}
