import { Module } from '@nestjs/common';
import type { Config } from '../core/config.js';
import { APP_CONFIG, HTTP_FETCH, OAUTH_PROVIDERS, type FetchFn } from '../core/tokens.js';
import { ErpNextProvider, type OAuthProvider } from './providers.js';
import { VaultService } from './vault.service.js';

/** FR-17 token vault and the OAuth providers it can connect to. */
@Module({
  providers: [
    VaultService,
    {
      provide: OAUTH_PROVIDERS,
      inject: [APP_CONFIG, HTTP_FETCH],
      useFactory: (cfg: Config, fetchFn: FetchFn) =>
        new Map<string, OAuthProvider>([['erpnext', new ErpNextProvider(cfg, fetchFn)]]),
    },
  ],
  exports: [VaultService, OAUTH_PROVIDERS],
})
export class VaultModule {}
