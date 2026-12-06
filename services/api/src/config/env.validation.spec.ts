import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateEnv } from './env.validation.js';

const base = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db?schema=public',
  JWT_SECRET: 'unit-test-secret-that-is-long-enough-1234',
};

test('applies defaults and converts numeric strings', () => {
  const env = validateEnv({ ...base, API_PORT: '3999', REDIS_PORT: '6380' });
  assert.equal(env.API_PORT, 3999);
  assert.equal(env.REDIS_PORT, 6380);
  assert.equal(env.API_GLOBAL_PREFIX, 'api');
  assert.equal(env.NODE_ENV, 'development');
});

test('rejects a missing DATABASE_URL', () => {
  assert.throws(() => validateEnv({}), /DATABASE_URL/);
});

test('rejects an out-of-range port', () => {
  assert.throws(() => validateEnv({ ...base, API_PORT: '70000' }), /API_PORT/);
});

test('rejects an unknown NODE_ENV', () => {
  assert.throws(() => validateEnv({ ...base, NODE_ENV: 'staging' }), /NODE_ENV/);
});
