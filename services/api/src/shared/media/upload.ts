import { mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { diskStorage } from 'multer';

/**
 * Staging folder for uploads. Resolved at request time so it follows the configured storage root.
 * Files are written here first, validated by content, then moved to their permanent place.
 */
export function stagingDir(): string {
  const dir = path.resolve(process.env.MEDIA_STORAGE_DIR ?? './storage', 'staging');
  mkdirSync(dir, { recursive: true });
  return dir;
}

/** Multer options: staged to disk under a random name, one file, size-capped. */
export function uploadOptions(maxBytes: number) {
  return {
    storage: diskStorage({
      destination: (_req, _file, cb) => cb(null, stagingDir()),
      filename: (_req, _file, cb) => cb(null, randomUUID()),
    }),
    limits: { fileSize: maxBytes, files: 1 },
  };
}
