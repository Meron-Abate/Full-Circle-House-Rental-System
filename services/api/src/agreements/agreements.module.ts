import { Module } from '@nestjs/common';
import { AgreementsController, NegotiationsController } from './agreements.controllers';
import { AgreementsService } from './agreements.service';

@Module({
  controllers: [NegotiationsController, AgreementsController],
  providers: [AgreementsService],
  exports: [AgreementsService],
})
export class AgreementsModule {}
