import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { createReadStream, promises as fs } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';

/**
 * Local-disk media storage. Files live outside the web root and are only served
 * through the API, after an access check. Stage 17 can swap this for S3/R2 behind the same methods.
 *
 * Keys are generated here (UUID + detected extension). Client file names never reach the filesystem.
 */
@Injectable()
export class MediaStorageService {
  private readonly logger = new Logger(MediaStorageService.name);
  private readonly root: string;

  constructor(config: ConfigService) {
    this.root = path.resolve(config.get<string>('MEDIA_STORAGE_DIR', './storage'));
  }

  get stagingDir(): string {
    return path.join(this.root, 'staging');
  }

  async ensureDirs(): Promise<void> {
    await fs.mkdir(this.stagingDir, { recursive: true });
    await fs.mkdir(path.join(this.root, 'properties'), { recursive: true });
  }

  /** Moves a validated staged file into its permanent place and returns the storage key. */
  async commit(stagedPath: string, propertyId: string, ext: string): Promise<string> {
    const key = path.posix.join('properties', propertyId, `${randomUUID()}.${ext}`);
    const target = this.resolveKey(key);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.rename(stagedPath, target);
    return key;
  }

  /** Moves a staged file into a private folder owned by one user. Never served without an access check. */
  async commitPrivate(stagedPath: string, folder: string, ownerId: string, ext: string): Promise<string> {
    const key = path.posix.join('private', folder, ownerId, `${randomUUID()}.${ext}`);
    const target = this.resolveKey(key);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.rename(stagedPath, target);
    return key;
  }

  async discard(stagedPath: string): Promise<void> {
    await fs.rm(stagedPath, { force: true });
  }

  async remove(key: string): Promise<void> {
    await fs.rm(this.resolveKey(key), { force: true });
  }

  openRead(key: string): Readable {
    return createReadStream(this.resolveKey(key));
  }

  async exists(key: string): Promise<boolean> {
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
}
