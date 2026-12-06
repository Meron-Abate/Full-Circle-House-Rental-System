import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { ConfigService } from '@nestjs/config';
import { MediaStorageService } from './media-storage.service.js';

function storageAt(root: string): MediaStorageService {
  const config = { get: (_k: string, d: string) => root ?? d } as unknown as ConfigService;
  return new MediaStorageService(config);
}

test('keys that escape the storage root are refused', () => {
  const svc = storageAt(path.resolve('/tmp/hrp-media-test'));
  assert.throws(() => svc.resolveKey('../../etc/passwd'), /Invalid storage key/);
  assert.throws(() => svc.resolveKey('properties/../../outside.txt'), /Invalid storage key/);
});

test('keys inside the root resolve to paths under the root', () => {
  const root = path.resolve('/tmp/hrp-media-test');
  const svc = storageAt(root);
  const resolved = svc.resolveKey('properties/abc/file.jpg');
  assert.ok(resolved.startsWith(root + path.sep));
});
