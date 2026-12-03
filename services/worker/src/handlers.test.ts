import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handlePing, handlers, JOB_SYSTEM_PING, PingJobData } from './handlers';
import type { Job } from 'bullmq';

test('system.ping echoes the message and returns a processed timestamp', async () => {
  const data: PingJobData = { message: 'hello', enqueuedAt: '2026-01-01T00:00:00.000Z' };
  const job = { data } as unknown as Job<PingJobData>;

  const result = await handlePing(job as Job<PingJobData, never>);

  assert.equal(result.pong, true);
  assert.equal(result.echo, 'hello');
  assert.equal(result.enqueuedAt, data.enqueuedAt);
  assert.ok(!Number.isNaN(Date.parse(result.processedAt)));
});

test('a handler is registered for every known job name', () => {
  assert.equal(typeof handlers[JOB_SYSTEM_PING], 'function');
});
