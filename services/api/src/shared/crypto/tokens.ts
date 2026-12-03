import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

/** 256-bit random token, URL-safe. Used for refresh tokens. */
export function generateOpaqueToken(): string {
  return randomBytes(32).toString('base64url');
}

/** SHA-256 hex digest. Safe for high-entropy values (refresh tokens) that are stored hashed. */
export function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/** Keyed HMAC for low-entropy values (verification codes), so a database leak alone is not enough to brute-force them. */
export function hmacHex(secret: string, value: string): string {
  return createHmac('sha256', secret).update(value).digest('hex');
}

/** Uniformly random numeric code, e.g. 6 digits, with leading zeros preserved. */
export function generateNumericCode(digits: number): string {
  const max = 10 ** digits;
  return randomInt(max).toString().padStart(digits, '0');
}

export function safeEqualHex(a: string, b: string): boolean {
  if (!/^([0-9a-f]{2})+$/i.test(a) || !/^([0-9a-f]{2})+$/i.test(b)) return false;
  const ba = Buffer.from(a, 'hex');
  const bb = Buffer.from(b, 'hex');
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}
