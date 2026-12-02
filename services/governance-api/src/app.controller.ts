import { Controller, Get, Inject } from '@nestjs/common';
import { Callers, CurrentActor, type Actor } from './common/service-auth/callers.decorator.js';
import type { Db } from './core/db.js';
import type { HandlerRegistry } from './core/handlers.js';
import { DB, HANDLERS } from './core/tokens.js';

@Controller()
export class AppController {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(HANDLERS) private readonly handlers: HandlerRegistry,
  ) {}

  /** Liveness + database check; lists the write actions this instance can execute. */
  @Get('health')
  async health() {
    await this.db.query('SELECT 1');
    return { status: 'ok', actions: this.handlers.list() };
  }

  /** Who the dashboard is acting for, and whether they are an Admin (the one place that decides it). */
  @Get('v1/me')
  @Callers('dashboard')
  me(@CurrentActor() actor: Actor) {
    return { email: actor.email, isAdmin: actor.isAdmin };
  }
}
