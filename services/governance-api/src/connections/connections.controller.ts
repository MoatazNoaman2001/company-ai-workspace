import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { AdminOnly, Callers, CurrentActor, type Actor } from '../common/service-auth/callers.decorator.js';
import { HttpError } from '../core/errors.js';
import { VaultService } from '../vault/vault.service.js';
import { ConnectionsService } from './connections.service.js';

const CONNECTOR = /^[a-z][a-z0-9-]{1,31}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const checkConnector = (c: string) => {
  if (!CONNECTOR.test(c)) throw new HttpError(404, 'unknown_connector', 'Unknown connector.');
  return c;
};
const completeBody = z.object({ code: z.string().min(1).max(2000), state: z.string().min(16).max(200) });

/**
 * FR-17 My connections. Only the dashboard calls these (the user is signed in there); no route ever returns a
 * token. MCP servers never see vault credentials: approved actions run inside governance-api.
 */
@Controller('v1')
export class ConnectionsController {
  constructor(
    @Inject(ConnectionsService) private readonly connections: ConnectionsService,
    @Inject(VaultService) private readonly vault: VaultService,
  ) {}

  @Get('connections')
  @Callers('dashboard')
  async list(@CurrentActor() actor: Actor) {
    return { items: await this.connections.list(actor.email) };
  }

  @Post('connections/:connector/start')
  @HttpCode(200)
  @Callers('dashboard')
  start(@Param('connector') connector: string, @CurrentActor() actor: Actor) {
    return this.connections.start(actor.email, checkConnector(connector));
  }

  @Post('connections/:connector/complete')
  @HttpCode(200)
  @Callers('dashboard')
  complete(@Param('connector') connector: string, @Body() body: unknown, @CurrentActor() actor: Actor) {
    const b = completeBody.parse(body);
    return this.connections.complete(actor.email, checkConnector(connector), b.code, b.state);
  }

  /** FR-13: the user disconnects their own account. Credentials are deleted at once and revoked at the provider. */
  @Delete('connections/:connector')
  @Callers('dashboard')
  async disconnect(@Param('connector') connector: string, @CurrentActor() actor: Actor) {
    const removed = await this.vault.disconnect(actor.email, checkConnector(connector), actor.email);
    return { connector, connected: false, removed };
  }

  /** FR-13 admin view: who has which account connected (never tokens). */
  @Get('admin/connections')
  @Callers('dashboard')
  @AdminOnly()
  async all() {
    return { items: await this.vault.listAll() };
  }

  /** FR-13: an Admin revokes one connector for one user. */
  @Delete('admin/users/:email/connections/:connector')
  @Callers('dashboard')
  @AdminOnly()
  async revokeOne(@Param('email') email: string, @Param('connector') connector: string, @CurrentActor() actor: Actor) {
    const user = email.trim().toLowerCase();
    if (!EMAIL.test(user)) throw new HttpError(400, 'invalid_email', 'Invalid email.');
    const removed = await this.vault.disconnect(user, checkConnector(connector), actor.email);
    return { user, connector, removed };
  }

  /** FR-14 offboarding: an Admin removes every stored credential of a user. */
  @Delete('admin/users/:email/connections')
  @Callers('dashboard')
  @AdminOnly()
  async offboard(@Param('email') email: string, @CurrentActor() actor: Actor) {
    const user = email.trim().toLowerCase();
    if (!EMAIL.test(user)) throw new HttpError(400, 'invalid_email', 'Invalid email.');
    return { user, disconnected: await this.vault.disconnectAll(user, actor.email) };
  }
}
