import { Module } from '@nestjs/common';
import { ActionsModule } from '../actions/actions.module.js';
import { ApprovalsController } from './approvals.controller.js';
import { ApprovalsService } from './approvals.service.js';
import { ExpirySweeper } from './expiry.sweeper.js';

@Module({
  imports: [ActionsModule],
  controllers: [ApprovalsController],
  providers: [ApprovalsService, ExpirySweeper],
  exports: [ApprovalsService],
})
export class ApprovalsModule {}
