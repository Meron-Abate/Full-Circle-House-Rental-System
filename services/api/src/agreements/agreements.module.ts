import { Module } from '@nestjs/common';
import { AgreementsController, NegotiationsController } from './agreements.controllers.js';
import { AgreementsService } from './agreements.service.js';

@Module({
  controllers: [NegotiationsController, AgreementsController],
  providers: [AgreementsService],
  exports: [AgreementsService],
})
export class AgreementsModule {}
