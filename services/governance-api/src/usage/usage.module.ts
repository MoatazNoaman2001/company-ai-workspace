import { Module } from '@nestjs/common';
import type { Config } from '../core/config.js';
import { APP_CONFIG, USAGE_SOURCE } from '../core/tokens.js';
import { UsageController } from './usage.controller.js';
import { UsageService } from './usage.service.js';
import { MongoUsageSource } from './usage.source.js';

/** FR-04 / FR-12: model usage copied from LibreChat; My usage and Admin spend. Tests override USAGE_SOURCE. */
@Module({
  controllers: [UsageController],
  providers: [
    UsageService,
    { provide: USAGE_SOURCE, inject: [APP_CONFIG], useFactory: (cfg: Config) => new MongoUsageSource(cfg.LIBRECHAT_MONGO_URI) },
  ],
})
export class UsageModule {}
