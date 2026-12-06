import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import { Redis } from 'ioredis';
import { REDIS_CLIENT } from '../redis/redis.module.js';
import { sha256Hex } from '../crypto/tokens.js';

/**
 * Fixed-window counters in Redis. Keys are hashed so that emails and IP
 * addresses never appear in Redis key names.
 */
@Injectable()
export class RateLimitService {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  private key(scope: string, subject: string): string {
    return `rl:${scope}:${sha256Hex(subject)}`;
  }

  /** Throws 429 when the subject has reached `max` hits in the current window. */
  async assertNotLimited(scope: string, subject: string, max: number): Promise<void> {
    const raw = await this.redis.get(this.key(scope, subject));
    if (raw !== null && Number(raw) >= max) {
      throw new HttpException(
        'Too many attempts. Please wait a while and try again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /** Records one hit. The window starts at the first hit. */
  async hit(scope: string, subject: string, windowSeconds: number): Promise<void> {
    const key = this.key(scope, subject);
    const count = await this.redis.incr(key);
    if (count === 1) {
      await this.redis.expire(key, windowSeconds);
    }
  }

  async reset(scope: string, subject: string): Promise<void> {
    await this.redis.del(this.key(scope, subject));
  }
}
