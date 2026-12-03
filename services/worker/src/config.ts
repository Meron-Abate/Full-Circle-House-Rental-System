export interface WorkerConfig {
  databaseUrl: string | undefined;
  redis: { host: string; port: number; password?: string };
  concurrency: number;
  logLevel: string;
}

/** Reads and validates worker configuration. Throws on invalid input. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): WorkerConfig {
  const port = Number(env.REDIS_PORT ?? 6379);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`REDIS_PORT must be a valid port, got "${env.REDIS_PORT}"`);
  }

  const concurrency = Number(env.WORKER_CONCURRENCY ?? 5);
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 100) {
    throw new Error(
      `WORKER_CONCURRENCY must be an integer between 1 and 100, got "${env.WORKER_CONCURRENCY}"`,
    );
  }

  return {
    databaseUrl: env.DATABASE_URL,
    redis: {
      host: env.REDIS_HOST ?? 'localhost',
      port,
      password: env.REDIS_PASSWORD || undefined,
    },
    concurrency,
    logLevel: env.LOG_LEVEL ?? 'info',
  };
}
