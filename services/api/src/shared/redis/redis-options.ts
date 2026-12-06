import type { RedisOptions } from 'ioredis';

interface RedisSettings {
  REDIS_URL?: string;
  REDIS_HOST?: string;
  REDIS_PORT?: number | string;
  REDIS_PASSWORD?: string;
}

/**
 * Connection options for ioredis and BullMQ.
 * REDIS_URL (redis:// or rediss://, as hosted providers such as Upstash give it) wins;
 * otherwise REDIS_HOST / REDIS_PORT / REDIS_PASSWORD are used, as in local development.
 */
export function redisOptions(settings: RedisSettings): RedisOptions {
  const url = settings.REDIS_URL?.trim();
  if (url) {
    const u = new URL(url);
    if (u.protocol !== 'redis:' && u.protocol !== 'rediss:') {
      throw new Error('REDIS_URL must start with redis:// or rediss://');
    }
    return {
      host: u.hostname,
      port: u.port ? Number(u.port) : 6379,
      username: u.username ? decodeURIComponent(u.username) : undefined,
      password: u.password ? decodeURIComponent(u.password) : undefined,
      tls: u.protocol === 'rediss:' ? {} : undefined,
    };
  }
  return {
    host: settings.REDIS_HOST || 'localhost',
    port: Number(settings.REDIS_PORT ?? 6379),
    password: settings.REDIS_PASSWORD || undefined,
  };
}
