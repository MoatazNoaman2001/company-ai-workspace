import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import { loadConfig, type Config } from './config.js';
import { createPgDb, type Db } from './db.js';
import { JsonLogger } from './json-logger.js';
import { migrate } from './migrations.js';
import { APP_CONFIG, CLOCK, DB, HTTP_FETCH, type FetchFn } from './tokens.js';

/**
 * Global infrastructure: configuration, clock, database (migrated on startup) and the HTTP client for
 * connector providers. Tests override DB, CLOCK, APP_CONFIG and HTTP_FETCH.
 */
@Global()
@Module({
  providers: [
    { provide: APP_CONFIG, useFactory: (): Config => loadConfig() },
    { provide: CLOCK, useValue: () => new Date() },
    { provide: HTTP_FETCH, useValue: ((input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(15_000) })) satisfies FetchFn },
    {
      provide: DB,
      inject: [APP_CONFIG],
      useFactory: async (cfg: Config): Promise<Db> => {
        const db = createPgDb(cfg.DATABASE_URL);
        const applied = await migrate(db);
        new JsonLogger().log({ event: 'migrated', applied });
        return db;
      },
    },
  ],
  exports: [APP_CONFIG, CLOCK, DB, HTTP_FETCH],
})
export class CoreModule implements OnApplicationShutdown {
  constructor(@Inject(DB) private readonly db: Db) {}

  async onApplicationShutdown(): Promise<void> {
    await this.db.close();
  }
}
