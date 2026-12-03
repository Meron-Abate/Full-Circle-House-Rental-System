import { config as loadEnv } from 'dotenv';
import path from 'node:path';

// Load the repository-root .env (single source of truth for local config).
loadEnv({ path: path.resolve(__dirname, '../../../.env') });
import { Worker, Job } from 'bullmq';
import { loadConfig } from './config';
import { handlers } from './handlers';

const QUEUE_SYSTEM = 'system';

function log(level: 'info' | 'error' | 'warn', msg: string, extra?: Record<string, unknown>): void {
  const line = { level, time: new Date().toISOString(), service: 'worker', msg, ...extra };
  // Structured JSON to stdout; the API uses pino, the worker keeps dependencies minimal.
  console.log(JSON.stringify(line));
}

async function main(): Promise<void> {
  const config = loadConfig();

  const worker = new Worker(
    QUEUE_SYSTEM,
    async (job: Job) => {
      const handler = handlers[job.name];
      if (!handler) {
        throw new Error(`No handler registered for job "${job.name}"`);
      }
      return handler(job);
    },
    {
      connection: {
        host: config.redis.host,
        port: config.redis.port,
        password: config.redis.password,
        maxRetriesPerRequest: null,
      },
      concurrency: config.concurrency,
    },
  );

  worker.on('ready', () => log('info', 'worker connected to redis', { queue: QUEUE_SYSTEM }));
  worker.on('completed', (job) => log('info', 'job completed', { jobId: job.id, job: job.name }));
  worker.on('failed', (job, err) =>
    log('error', 'job failed', { jobId: job?.id, job: job?.name, error: err.message }),
  );
  worker.on('error', (err) => log('error', 'worker error', { error: err.message }));

  const shutdown = async (signal: string): Promise<void> => {
    log('info', 'shutting down', { signal });
    await worker.close();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err: Error) => {
  log('error', 'fatal startup error', { error: err.message });
  process.exit(1);
});
