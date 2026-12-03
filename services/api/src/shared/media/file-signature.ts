/**
 * Identifies uploaded files by their leading bytes ("magic numbers").
 * The client's Content-Type and file name are never trusted.
 */

export type DetectedMedia =
  | { kind: 'IMAGE'; mime: 'image/jpeg' | 'image/png' | 'image/webp'; ext: 'jpg' | 'png' | 'webp' }
  | { kind: 'VIDEO'; mime: 'video/mp4'; ext: 'mp4' };

export function detectMedia(head: Buffer): DetectedMedia | null {
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) {
    return { kind: 'IMAGE', mime: 'image/jpeg', ext: 'jpg' };
  }
  if (
    head.length >= 8 &&
    head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return { kind: 'IMAGE', mime: 'image/png', ext: 'png' };
  }
  if (
    head.length >= 12 &&
    head.subarray(0, 4).toString('ascii') === 'RIFF' &&
    head.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { kind: 'IMAGE', mime: 'image/webp', ext: 'webp' };
  }
  // ISO base media file: bytes 4..8 are "ftyp". Brand is not checked so common MP4 variants are accepted.
  if (head.length >= 12 && head.subarray(4, 8).toString('ascii') === 'ftyp') {
    return { kind: 'VIDEO', mime: 'video/mp4', ext: 'mp4' };
  }
  return null;
}

export const MEDIA_LIMITS = {
  imageMaxBytes: 8 * 1024 * 1024,
  videoMaxBytes: 200 * 1024 * 1024,
  maxImagesPerProperty: 40,
  maxVideosPerProperty: 2,
} as const;

/** Documents a renter may upload: images or PDF, identified by content. */
export function detectDocument(
  head: Buffer,
): DetectedMedia | { kind: 'DOCUMENT'; mime: 'application/pdf'; ext: 'pdf' } | null {
  if (head.length >= 5 && head.subarray(0, 5).toString('ascii') === '%PDF-') {
    return { kind: 'DOCUMENT', mime: 'application/pdf', ext: 'pdf' };
  }
  const image = detectMedia(head);
  return image?.kind === 'IMAGE' ? image : null;
}

export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;
