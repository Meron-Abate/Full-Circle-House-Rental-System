import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectMedia } from './file-signature.js';

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 0x01]);
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);
const webp = Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'binary');
const mp4 = Buffer.from([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);

test('recognises JPEG, PNG, WebP and MP4 by content', () => {
  assert.deepEqual(detectMedia(jpeg)?.mime, 'image/jpeg');
  assert.deepEqual(detectMedia(png)?.mime, 'image/png');
  assert.deepEqual(detectMedia(webp)?.mime, 'image/webp');
  assert.deepEqual(detectMedia(mp4)?.mime, 'video/mp4');
  assert.equal(detectMedia(mp4)?.kind, 'VIDEO');
});

test('rejects text and executables even when they look like images by name', () => {
  assert.equal(detectMedia(Buffer.from('<?php echo 1; ?>')), null);
  assert.equal(detectMedia(Buffer.from('MZ\x90\x00\x03\x00\x00\x00')), null, 'Windows executable');
  assert.equal(detectMedia(Buffer.from('GIF89a')), null, 'GIF is not an accepted type');
});

test('rejects truncated and empty input', () => {
  assert.equal(detectMedia(Buffer.alloc(0)), null);
  assert.equal(detectMedia(jpeg.subarray(0, 2)), null);
  assert.equal(detectMedia(png.subarray(0, 4)), null);
  assert.equal(detectMedia(webp.subarray(0, 10)), null);
});

test('RIFF containers that are not WebP are rejected', () => {
  const wav = Buffer.from('RIFF\x24\x00\x00\x00WAVEfmt ', 'binary');
  assert.equal(detectMedia(wav), null);
});
