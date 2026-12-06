import { Global, Inject, Module, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { redisOptions } from '../redis/redis-options.js';
import { QUEUE_SYSTEM } from './queue.constants.js';

export const SYSTEM_QUEUE = Symbol('SYSTEM_QUEUE');

function connectionFrom(config: ConfigService) {
  const o = redisOptions({
    REDIS_URL: config.get<string>('REDIS_URL') || config.get<string>('KV_URL'),
    REDIS_HOST: config.get<string>('REDIS_HOST'),
    REDIS_PORT: config.get<number>('REDIS_PORT'),
    REDIS_PASSWORD: config.get<string>('REDIS_PASSWORD'),
  });
  return {
    host: o.host,
    port: o.port,
    username: o.username,
    password: o.password,
    tls: o.tls,
    maxRetriesPerRequest: null,
  };
}

@Global()
@Module({
  providers: [
    {
      provide: SYSTEM_QUEUE,
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        new Queue(QUEUE_SYSTEM, {
          connection: connectionFrom(config),
          defaultJobOptions: {
            attempts: 3,
            backoff: { type: 'exponential', delay: 1000 },
            removeOnComplete: { count: 500 },
            removeOnFail: { count: 1000 },
          },
        }),
    },
  ],
  exports: [SYSTEM_QUEUE],
})
export class QueueModule implements OnModuleDestroy {
  constructor(@Inject(SYSTEM_QUEUE) private readonly systemQueue: Queue) {}

  async onModuleDestroy(): Promise<void> {
    await this.systemQueue.close();
  }
}
