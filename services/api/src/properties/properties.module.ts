import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AmenitiesController } from './amenities.controller';
import { PropertiesController } from './properties.controller';
import { PropertiesService } from './properties.service';
import { PropertyMediaService } from './property-media.service';

@Module({
  imports: [AuthModule],
  controllers: [PropertiesController, AmenitiesController],
  providers: [PropertiesService, PropertyMediaService],
  exports: [PropertiesService],
})
export class PropertiesModule {}
