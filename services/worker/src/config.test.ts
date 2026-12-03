import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from './config';

test('loadConfig applies defaults', () => {
  const cfg = loadConfig({});
  assert.equal(cfg.redis.host, 'localhost');
  assert.equal(cfg.redis.port, 6379);
  assert.equal(cfg.concurrency, 5);
  assert.equal(cfg.redis.password, undefined);
});

test('loadConfig rejects an invalid Redis port', () => {
  assert.throws(() => loadConfig({ REDIS_PORT: 'abc' }), /REDIS_PORT/);
});

test('loadConfig rejects out-of-range concurrency', () => {
  assert.throws(() => loadConfig({ WORKER_CONCURRENCY: '0' }), /WORKER_CONCURRENCY/);
});
