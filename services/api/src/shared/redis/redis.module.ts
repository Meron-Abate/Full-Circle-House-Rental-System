import { Global, Inject, Module, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import { redisOptions } from './redis-options.js';

export const REDIS_CLIENT = Symbol('REDIS_CLIENT');

@Global()
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new Redis({
          ...redisOptions({
            REDIS_URL: config.get<string>('REDIS_URL') || config.get<string>('KV_URL'),
            REDIS_HOST: config.get<string>('REDIS_HOST'),
            REDIS_PORT: config.get<number>('REDIS_PORT'),
            REDIS_PASSWORD: config.get<string>('REDIS_PASSWORD'),
          }),
          maxRetriesPerRequest: 3,
        }),
    },
  ],
  exports: [REDIS_CLIENT],
})
export class RedisModule implements OnModuleDestroy {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async onModuleDestroy(): Promise<void> {
    await this.redis.quit();
  }
}
