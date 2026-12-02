import { Controller, Get, Inject } from '@nestjs/common';
import { AdminOnly, Callers } from '../common/service-auth/callers.decorator.js';
import { AdminService } from './admin.service.js';

/** FR-16 admin area: overview and connector health. Dashboard only, Admins only. */
@Controller('v1/admin')
export class AdminController {
  constructor(@Inject(AdminService) private readonly admin: AdminService) {}

  @Get('overview')
  @Callers('dashboard')
  @AdminOnly()
  overview() {
    return this.admin.overview();
  }

  @Get('health')
  @Callers('dashboard')
  @AdminOnly()
  health() {
    return this.admin.health();
  }
}
