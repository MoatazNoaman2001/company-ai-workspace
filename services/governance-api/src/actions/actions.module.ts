import { Module } from '@nestjs/common';
import type { Config } from '../core/config.js';
import { HandlerRegistry } from '../core/handlers.js';
import { APP_CONFIG, HANDLERS, HTTP_FETCH, type FetchFn } from '../core/tokens.js';
import { VaultModule } from '../vault/vault.module.js';
import { VaultService } from '../vault/vault.service.js';
import { CreateQuotationHandler } from './erpnext/create-quotation.handler.js';

/** The connector write actions governance-api can execute after approval. Tests override HANDLERS. */
@Module({
  imports: [VaultModule],
  providers: [
    {
      provide: HANDLERS,
      inject: [APP_CONFIG, VaultService, HTTP_FETCH],
      useFactory: (cfg: Config, vault: VaultService, fetchFn: FetchFn) =>
        new HandlerRegistry().register(new CreateQuotationHandler(cfg, vault, fetchFn)),
    },
  ],
  exports: [HANDLERS],
})
export class ActionsModule {}
