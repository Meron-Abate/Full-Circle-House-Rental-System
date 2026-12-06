import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword } from './password.js';
import { signJwt, verifyJwt } from './jwt.js';
import { generateNumericCode, hmacHex, safeEqualHex, sha256Hex } from './tokens.js';

test('password hash verifies the right password and rejects others', async () => {
  const stored = await hashPassword('correct-horse-42');
  assert.equal(stored.split('$')[0], 'scrypt');
  assert.equal(await verifyPassword('correct-horse-42', stored), true);
  assert.equal(await verifyPassword('wrong-horse-42', stored), false);
});

test('password hashes use a fresh salt each time', async () => {
  const a = await hashPassword('same-password-1');
  const b = await hashPassword('same-password-1');
  assert.notEqual(a, b);
});

test('verifyPassword rejects malformed stored values', async () => {
  assert.equal(await verifyPassword('x', 'not-a-hash'), false);
  assert.equal(await verifyPassword('x', 'md5$1$2$3$4$5'), false);
});

const SECRET = 'unit-test-secret-that-is-long-enough-1234';

test('JWT round trip returns the claims', () => {
  const token = signJwt({ sub: 'user-1', sid: 'session-1' }, SECRET, 60);
  const claims = verifyJwt(token, SECRET);
  assert.ok(claims);
  assert.equal(claims.sub, 'user-1');
  assert.equal(claims.sid, 'session-1');
});

test('JWT signed with another secret is rejected', () => {
  const token = signJwt({ sub: 'u', sid: 's' }, SECRET, 60);
  assert.equal(verifyJwt(token, 'a-different-secret-that-is-also-long-123'), null);
});

test('JWT with a tampered payload is rejected', () => {
  const [h, , s] = signJwt({ sub: 'u', sid: 's' }, SECRET, 60).split('.');
  const forged = Buffer.from(
    JSON.stringify({ sub: 'admin', sid: 's', iss: 'hrp-api', exp: 9999999999 }),
  ).toString('base64url');
  assert.equal(verifyJwt(`${h}.${forged}.${s}`, SECRET), null);
});

test('expired JWT is rejected', () => {
  const token = signJwt({ sub: 'u', sid: 's' }, SECRET, -10);
  assert.equal(verifyJwt(token, SECRET), null);
});

test('numeric codes have the requested length and only digits', () => {
  for (let i = 0; i < 200; i++) {
    const code = generateNumericCode(6);
    assert.equal(code.length, 6);
    assert.match(code, /^\d{6}$/);
  }
});

test('HMAC codes depend on the key and the value', () => {
  assert.equal(hmacHex('k', 'v'), hmacHex('k', 'v'));
  assert.notEqual(hmacHex('k', 'v'), hmacHex('k2', 'v'));
  assert.notEqual(hmacHex('k', 'v'), hmacHex('k', 'v2'));
});

test('sha256 and constant-time comparison behave as expected', () => {
  const digest = sha256Hex('token');
  assert.equal(digest.length, 64);
  assert.equal(safeEqualHex(digest, sha256Hex('token')), true);
  assert.equal(safeEqualHex(digest, sha256Hex('other')), false);
  assert.equal(safeEqualHex('zz', 'zz'), false);
});
