import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AmenitiesController } from './amenities.controller.js';
import { PropertiesController } from './properties.controller.js';
import { PropertiesService } from './properties.service.js';
import { PropertyMediaService } from './property-media.service.js';

@Module({
  imports: [AuthModule],
  controllers: [PropertiesController, AmenitiesController],
  providers: [PropertiesService, PropertyMediaService],
  exports: [PropertiesService],
})
export class PropertiesModule {}
