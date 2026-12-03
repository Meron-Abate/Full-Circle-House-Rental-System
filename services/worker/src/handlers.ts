import type { Job } from 'bullmq';

/** Job names. Must match the constants used by the API producer. */
export const JOB_SYSTEM_PING = 'system.ping';

export interface PingJobData {
  message: string;
  enqueuedAt: string;
}

export interface PingJobResult {
  pong: true;
  echo: string;
  enqueuedAt: string;
  processedAt: string;
  workerPid: number;
}

/**
 * Handles system.ping. Returns a payload the API can read back, proving the
 * producer -> Redis -> consumer round trip works.
 */
export async function handlePing(job: Job<PingJobData, PingJobResult>): Promise<PingJobResult> {
  return {
    pong: true,
    echo: job.data.message,
    enqueuedAt: job.data.enqueuedAt,
    processedAt: new Date().toISOString(),
    workerPid: process.pid,
  };
}

export type JobHandler = (job: Job) => Promise<unknown>;

export const handlers: Record<string, JobHandler> = {
  [JOB_SYSTEM_PING]: handlePing as JobHandler,
};
