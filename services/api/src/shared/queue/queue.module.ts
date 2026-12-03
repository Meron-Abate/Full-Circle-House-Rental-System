import { Global, Inject, Module, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { QUEUE_SYSTEM } from './queue.constants';

export const SYSTEM_QUEUE = Symbol('SYSTEM_QUEUE');

function connectionFrom(config: ConfigService) {
  return {
    host: config.get<string>('REDIS_HOST', 'localhost'),
    port: config.get<number>('REDIS_PORT', 6379),
    password: config.get<string>('REDIS_PASSWORD') || undefined,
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
