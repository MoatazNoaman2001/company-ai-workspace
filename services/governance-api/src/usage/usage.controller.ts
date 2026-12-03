import { Controller, Get, Inject, Query } from '@nestjs/common';
import { z } from 'zod';
import { AdminOnly, Callers, CurrentActor, type Actor } from '../common/service-auth/callers.decorator.js';
import { UsageService } from './usage.service.js';

const daysQuery = z.object({ days: z.coerce.number().int().min(1).max(366).default(30) });

/** FR-04 budgets and spend, FR-16 My usage. Dashboard only. */
@Controller('v1')
export class UsageController {
  constructor(@Inject(UsageService) private readonly usage: UsageService) {}

  /** The signed-in user's own usage only. */
  @Get('usage/me')
  @Callers('dashboard')
  me(@CurrentActor() actor: Actor, @Query() q: unknown) {
    return this.usage.forUser(actor.email, daysQuery.parse(q).days);
  }

  @Get('admin/spend')
  @Callers('dashboard')
  @AdminOnly()
  spend(@Query() q: unknown) {
    return this.usage.overall(daysQuery.parse(q).days);
  }
}
