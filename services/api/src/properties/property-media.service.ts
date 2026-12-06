import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { promises as fs } from 'node:fs';
import type { Readable } from 'node:stream';
import type { AuthenticatedUser } from '../common/types/authenticated-user.js';
import { AuditService } from '../shared/audit/audit.service.js';
import { detectMedia, MEDIA_LIMITS } from '../shared/media/file-signature.js';
import { MediaStorageService } from '../shared/media/media-storage.service.js';
import { PrismaService } from '../shared/prisma/prisma.service.js';
import { isPubliclyVisible, landlordCanEditDirectly, type PropertyStatus } from './property.rules.js';
import { PropertiesService, Viewer } from './properties.service.js';

export interface UploadedFileInfo {
  path: string;
  size: number;
  originalname?: string;
}

@Injectable()
export class PropertyMediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: MediaStorageService,
    private readonly properties: PropertiesService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Validates an upload by its content (not its claimed type), then stores it under a generated name.
   * The staged file is always removed if validation or storage fails.
   */
  async upload(user: AuthenticatedUser, propertyId: string, file: UploadedFileInfo | undefined, ip?: string) {
    if (!file) throw new BadRequestException('Attach a file in the "file" field');

    try {
      const property = await this.properties.loadOrFail(propertyId);
      this.properties.assertCanManage(user, property);
      this.assertEditableOrThrow(user, property.landlordId, property.status);

      const head = await readHead(file.path, 16);
      const detected = detectMedia(head);
      if (!detected) {
        throw new BadRequestException('Unsupported file. Upload a JPEG, PNG, WebP image or an MP4 video.');
      }

      const isImage = detected.kind === 'IMAGE';
      const maxBytes = isImage ? MEDIA_LIMITS.imageMaxBytes : MEDIA_LIMITS.videoMaxBytes;
      if (file.size > maxBytes) {
        throw new PayloadTooLargeException(
          `${isImage ? 'Images' : 'Videos'} must be ${Math.round(maxBytes / (1024 * 1024))} MB or smaller`,
        );
      }

      const existing = await this.prisma.propertyMedia.findMany({
        where: { propertyId },
        select: { kind: true, isCover: true },
      });
      const count = existing.filter((m) => m.kind === detected.kind).length;
      const limit = isImage ? MEDIA_LIMITS.maxImagesPerProperty : MEDIA_LIMITS.maxVideosPerProperty;
      if (count >= limit) {
        throw new ConflictException(`A listing can have at most ${limit} ${isImage ? 'photos' : 'videos'}`);
      }

      const key = await this.storage.commit(file.path, propertyId, detected.ext);
      try {
        const created = await this.prisma.propertyMedia.create({
          data: {
            propertyId,
            kind: detected.kind,
            storageKey: key,
            mimeType: detected.mime,
            sizeBytes: file.size,
            sortOrder: existing.length,
            isCover: isImage && !existing.some((m) => m.kind === 'IMAGE'),
          },
        });
        await this.markLiveEditIfNeeded(user, property.id, property.status, property.landlordId);
        await this.audit.record({
          actorId: user.id,
          action: 'PROPERTY_MEDIA_ADDED',
          entityType: 'Property',
          entityId: propertyId,
          metadata: { mediaId: created.id, kind: detected.kind, sizeBytes: file.size },
          ipAddress: ip,
        });
        return {
          id: created.id,
          kind: created.kind,
          mimeType: created.mimeType,
          sizeBytes: created.sizeBytes,
          isCover: created.isCover,
          url: `/api/v1/properties/${propertyId}/media/${created.id}`,
        };
      } catch (err) {
        await this.storage.remove(key).catch(() => undefined);
        throw err;
      }
    } finally {
      await this.storage.discard(file.path);
    }
  }

  async remove(user: AuthenticatedUser, propertyId: string, mediaId: string, ip?: string): Promise<void> {
    const property = await this.properties.loadOrFail(propertyId);
    this.properties.assertCanManage(user, property);
    this.assertEditableOrThrow(user, property.landlordId, property.status);

    const media = await this.prisma.propertyMedia.findFirst({ where: { id: mediaId, propertyId } });
    if (!media) throw new NotFoundException('Media not found');

    await this.prisma.propertyMedia.delete({ where: { id: mediaId } });
    await this.storage.remove(media.storageKey);

    if (media.isCover) {
      const nextImage = await this.prisma.propertyMedia.findFirst({
        where: { propertyId, kind: 'IMAGE' },
        orderBy: { sortOrder: 'asc' },
      });
      if (nextImage) {
        await this.prisma.propertyMedia.update({ where: { id: nextImage.id }, data: { isCover: true } });
      }
    }

    await this.markLiveEditIfNeeded(user, propertyId, property.status, property.landlordId);
    await this.audit.record({
      actorId: user.id,
      action: 'PROPERTY_MEDIA_REMOVED',
      entityType: 'Property',
      entityId: propertyId,
      metadata: { mediaId },
      ipAddress: ip,
    });
  }

  /** Returns a read stream for a media file if the viewer may see the listing. */
  async open(
    viewer: Viewer,
    propertyId: string,
    mediaId: string,
  ): Promise<{ stream: Readable; mimeType: string; sizeBytes: number }> {
    const property = await this.properties.loadOrFail(propertyId);
    const visible =
      isPubliclyVisible(property.status) || (viewer !== null && this.canSee(viewer, property.landlordId));
    if (!visible) throw new NotFoundException('Media not found');

    const media = await this.prisma.propertyMedia.findFirst({ where: { id: mediaId, propertyId } });
    const stream = media ? await this.storage.openStream(media.storageKey) : null;
    if (!media || !stream) throw new NotFoundException('Media not found');

    return {
      stream,
      mimeType: media.mimeType,
      sizeBytes: media.sizeBytes,
    };
  }

  private canSee(viewer: AuthenticatedUser, landlordId: string): boolean {
    return (
      (landlordId === viewer.id && viewer.permissions.includes('property:own')) ||
      viewer.permissions.includes('property:review') ||
      viewer.permissions.includes('property:moderate')
    );
  }

  /** Owners may change media only while the listing is editable. Live listings are allowed too, and go back to review. */
  private assertEditableOrThrow(user: AuthenticatedUser, landlordId: string, status: string): void {
    const owner = landlordId === user.id;
    if (!owner) return; // moderators may always change media
    if (landlordCanEditDirectly(status as PropertyStatus) || status === 'APPROVED') return;
    throw new ConflictException(
      `This listing is ${status.toLowerCase().replace('_', ' ')}. Photos cannot be changed right now.`,
    );
  }

  /** A live listing whose photos change by its owner goes back to review, like any other edit. */
  private async markLiveEditIfNeeded(
    user: AuthenticatedUser,
    propertyId: string,
    status: string,
    landlordId: string,
  ): Promise<void> {
    if (status !== 'APPROVED' || landlordId !== user.id) return;
    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.property.updateMany({
        where: { id: propertyId, status: 'APPROVED' },
        data: { status: 'SUBMITTED', statusReason: null, version: { increment: 1 } },
      });
      if (updated.count === 0) return;
      await tx.propertyVerification.create({
        data: {
          propertyId,
          action: 'SUBMITTED',
          fromStatus: 'APPROVED',
          toStatus: 'SUBMITTED',
          actorId: user.id,
          notes: 'Photos changed while live. Hidden until approved again.',
        },
      });
    });
  }
}

async function readHead(filePath: string, bytes: number): Promise<Buffer> {
  const handle = await fs.open(filePath, 'r');
  try {
    const buf = Buffer.alloc(bytes);
    const { bytesRead } = await handle.read(buf, 0, bytes, 0);
    return buf.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}
