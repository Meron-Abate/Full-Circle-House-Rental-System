import { Global, Module } from '@nestjs/common';
import { MediaStorageService } from './media/media-storage.service.js';
import { NotificationService } from './notifications/notification.service.js';
import { RateLimitService } from './rate-limit/rate-limit.service.js';

/** Cross-cutting services used by several feature modules. */
@Global()
@Module({
  providers: [RateLimitService, NotificationService, MediaStorageService],
  exports: [RateLimitService, NotificationService, MediaStorageService],
})
export class SharedModule {}
