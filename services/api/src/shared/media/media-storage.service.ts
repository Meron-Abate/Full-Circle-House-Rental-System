import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { createReadStream, promises as fs } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import { del as blobDel, get as blobGet, head as blobHead, put as blobPut } from '@vercel/blob';

/**
 * Media storage for property photos and private documents.
 *
 * Two backends behind the same methods:
 * - Local disk (default): files live outside the web root under MEDIA_STORAGE_DIR.
 * - Vercel Blob: used when BLOB_READ_WRITE_TOKEN is set (serverless hosting has no lasting disk).
 *   Blobs are stored as private, so files are still only served through the API after an access check.
 *
 * Uploads are always staged on local disk first (validated by content), then committed to the backend.
 * Keys are generated here (UUID + detected extension). Client file names never reach storage.
 */
@Injectable()
export class MediaStorageService {
  private readonly logger = new Logger(MediaStorageService.name);
  private readonly root: string;
  private readonly blobToken: string | undefined;

  constructor(config: ConfigService) {
    this.root = path.resolve(config.get<string>('MEDIA_STORAGE_DIR', './storage'));
    this.blobToken = config.get<string>('BLOB_READ_WRITE_TOKEN') || undefined;
  }

  /** True when files go to Vercel Blob instead of local disk. */
  get usesBlob(): boolean {
    return !!this.blobToken;
  }

  get stagingDir(): string {
    return path.join(this.root, 'staging');
  }

  async ensureDirs(): Promise<void> {
    await fs.mkdir(this.stagingDir, { recursive: true });
    if (!this.usesBlob) await fs.mkdir(path.join(this.root, 'properties'), { recursive: true });
  }

  /** Moves a validated staged file into its permanent place and returns the storage key. */
  async commit(stagedPath: string, propertyId: string, ext: string): Promise<string> {
    const key = path.posix.join('properties', propertyId, `${randomUUID()}.${ext}`);
    await this.store(stagedPath, key);
    return key;
  }

  /** Moves a staged file into a private folder owned by one user. Never served without an access check. */
  async commitPrivate(stagedPath: string, folder: string, ownerId: string, ext: string): Promise<string> {
    const key = path.posix.join('private', folder, ownerId, `${randomUUID()}.${ext}`);
    await this.store(stagedPath, key);
    return key;
  }

  async discard(stagedPath: string): Promise<void> {
    await fs.rm(stagedPath, { force: true });
  }

  async remove(key: string): Promise<void> {
    if (this.usesBlob) {
      await blobDel(this.checkKey(key), { token: this.blobToken });
      return;
    }
    await fs.rm(this.resolveKey(key), { force: true });
  }

  /** Opens a stored file for reading. Local disk only; prefer openStream, which works for both backends. */
  openRead(key: string): Readable {
    return createReadStream(this.resolveKey(key));
  }

  /** Opens a stored file for reading, or returns null when it does not exist. */
  async openStream(key: string): Promise<Readable | null> {
    if (this.usesBlob) {
      const result = await blobGet(this.checkKey(key), { access: 'private', token: this.blobToken });
      if (!result || result.statusCode !== 200 || !result.stream) return null;
      return Readable.fromWeb(result.stream as unknown as WebReadableStream<Uint8Array>);
    }
    if (!(await this.exists(key))) return null;
    return createReadStream(this.resolveKey(key));
  }

  async exists(key: string): Promise<boolean> {
    if (this.usesBlob) {
      try {
        await blobHead(this.checkKey(key), { token: this.blobToken });
        return true;
      } catch {
        return false;
      }
    }
    try {
      await fs.access(this.resolveKey(key));
      return true;
    } catch {
      return false;
    }
  }

  /** Resolves a key under the storage root and refuses anything that escapes it. */
  resolveKey(key: string): string {
    const resolved = path.resolve(this.root, key);
    if (!resolved.startsWith(this.root + path.sep)) {
      this.logger.warn(`Rejected storage key outside root: ${key}`);
      throw new Error('Invalid storage key');
    }
    return resolved;
  }

  /** Refuses blob keys that are absolute or climb out of their folder. */
  private checkKey(key: string): string {
    const normalised = path.posix.normalize(key.replace(/\\/g, '/'));
    if (normalised.startsWith('/') || normalised === '..' || normalised.startsWith('../')) {
      this.logger.warn(`Rejected storage key outside root: ${key}`);
      throw new Error('Invalid storage key');
    }
    return normalised;
  }

  private async store(stagedPath: string, key: string): Promise<void> {
    if (this.usesBlob) {
      const body = await fs.readFile(stagedPath);
      await blobPut(key, body, {
        access: 'private',
        addRandomSuffix: false,
        token: this.blobToken,
      });
      return;
    }
    const target = this.resolveKey(key);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.rename(stagedPath, target);
  }
}
