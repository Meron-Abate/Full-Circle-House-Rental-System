import { Global, Module } from '@nestjs/common';
import { MediaStorageService } from './media/media-storage.service';
import { NotificationService } from './notifications/notification.service';
import { RateLimitService } from './rate-limit/rate-limit.service';

/** Cross-cutting services used by several feature modules. */
@Global()
@Module({
  providers: [RateLimitService, NotificationService, MediaStorageService],
  exports: [RateLimitService, NotificationService, MediaStorageService],
})
export class SharedModule {}
