import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { CallerGuard } from '../common/caller/caller.guard.js';
import { ErpModule } from '../erp/erp.module.js';
import { McpController } from './mcp.controller.js';
import { McpService } from './mcp.service.js';

@Module({
  imports: [ErpModule, AuditModule],
  controllers: [McpController],
  providers: [McpService, CallerGuard],
})
export class McpModule {}
