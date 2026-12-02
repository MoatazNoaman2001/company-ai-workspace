import { Inject, Injectable, Module } from '@nestjs/common';
import { APP_CONFIG, type Config } from '../config/config.module.js';
import { ErpClient, type FetchFn } from './erp.client.js';

/** The fetch implementation used for ERPNext (overridden in tests). */
export const ERP_FETCH = Symbol('ERP_FETCH');

/** Creates an ERPNext client bound to one user's access token. Nothing is cached between requests. */
@Injectable()
export class ErpService {
  constructor(
    @Inject(ERP_FETCH) private readonly fetchFn: FetchFn,
    @Inject(APP_CONFIG) private readonly cfg: Config,
  ) {}

  forUser(accessToken: string): ErpClient {
    return new ErpClient(accessToken, this.cfg.ERP_URL, this.fetchFn);
  }
}

@Module({
  providers: [{ provide: ERP_FETCH, useValue: ((input, init) => fetch(input, init)) satisfies FetchFn }, ErpService],
  exports: [ErpService],
})
export class ErpModule {}
