import { Module } from '@nestjs/common';
import type { FetchFn } from '../erp/erp.client.js';
import { GOV_FETCH, GovernanceService } from './governance.service.js';

@Module({
  providers: [{ provide: GOV_FETCH, useValue: ((input, init) => fetch(input, init)) satisfies FetchFn }, GovernanceService],
  exports: [GovernanceService],
})
export class GovernanceModule {}
