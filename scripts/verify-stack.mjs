#!/usr/bin/env node
/**
 * End-to-end check for the Stage 1 foundation.
 *
 *   1. API health: PostgreSQL + PostGIS and Redis are reachable.
 *   2. Round trip: the API enqueues a job in Redis, the worker processes it,
 *      and the API returns the worker's result.
 *
 * Usage (with infra and API + worker running):
 *   npm run verify:stack
 *   API_URL=http://127.0.0.1:3000/api/v1 npm run verify:stack
 *
 * Exit code 0 = all checks passed. Non-zero = a check failed (details printed).
 */

const API_URL = (process.env.API_URL ?? 'http://127.0.0.1:3000/api/v1').replace(/\/$/, '');
const TIMEOUT_MS = Number(process.env.VERIFY_TIMEOUT_MS ?? 30_000);

const results = [];

function record(name, ok, detail) {
  results.push({ name, ok, detail });
  const mark = ok ? 'PASS' : 'FAIL';
  console.log(`[${mark}] ${name}${detail ? ` — ${detail}` : ''}`);
}

async function getJson(path, init) {
  const res = await fetch(`${API_URL}${path}`, { ...init, signal: AbortSignal.timeout(10_000) });
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

async function checkHealth() {
  try {
    const { status, body } = await getJson('/health');
    if (status !== 200 || body?.status !== 'ok') {
      record(
        'API health (database, redis)',
        false,
        `HTTP ${status} ${JSON.stringify(body?.dependencies ?? body)}`,
      );
      return false;
    }
    const postgis = body.postgisVersion ? body.postgisVersion.split(' ')[0] : 'unknown';
    record('API health (database, redis)', true, `PostgreSQL + PostGIS ${postgis}, Redis up`);
    return true;
  } catch (err) {
    record('API health (database, redis)', false, `API not reachable at ${API_URL}: ${err.message}`);
    return false;
  }
}

async function checkQueueRoundTrip() {
  const message = `verify-${Date.now()}`;
  let jobId;
  try {
    const enq = await getJson('/system/ping', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message }),
    });
    if (enq.status !== 202 || !enq.body?.jobId) {
      record('Enqueue ping job', false, `HTTP ${enq.status}`);
      return false;
    }
    jobId = enq.body.jobId;
    record('Enqueue ping job', true, `job ${jobId}`);
  } catch (err) {
    record('Enqueue ping job', false, err.message);
    return false;
  }

  const deadline = Date.now() + TIMEOUT_MS;
  let last;
  while (Date.now() < deadline) {
    const { body } = await getJson(`/system/ping/${jobId}`);
    last = body;
    if (body?.state === 'completed') {
      const echoed = body.result?.echo === message;
      record(
        'Worker processed job and returned result',
        echoed,
        echoed ? `worker pid ${body.result.workerPid}` : 'echo mismatch',
      );
      return echoed;
    }
    if (body?.state === 'failed') {
      record('Worker processed job and returned result', false, body.failedReason ?? 'job failed');
      return false;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  record(
    'Worker processed job and returned result',
    false,
    `timed out after ${TIMEOUT_MS} ms (last state: ${last?.state ?? 'unknown'}). Is the worker running?`,
  );
  return false;
}

const healthy = await checkHealth();
if (healthy) {
  await checkQueueRoundTrip();
}

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed.`);
// Set the exit code and let the event loop drain. Calling process.exit() while
// keep-alive sockets are open triggers a libuv assertion on Windows.
process.exitCode = failed === 0 ? 0 : 1;
