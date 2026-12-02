import { Module } from '@nestjs/common';
import { VaultModule } from '../vault/vault.module.js';
import { ConnectionsController } from './connections.controller.js';
import { ConnectionsService } from './connections.service.js';

/** FR-17 "My connections": connect and disconnect accounts (dashboard), offboarding (Admin). */
@Module({
  imports: [VaultModule],
  controllers: [ConnectionsController],
  providers: [ConnectionsService],
})
export class ConnectionsModule {}
