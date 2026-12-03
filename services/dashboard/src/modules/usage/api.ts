import 'server-only';
import { gov } from '../governance/client';
import type { UsageReport } from '../governance/types';
import { parsePeriod } from './period';

export { PERIODS, parsePeriod } from './period';

/** The signed-in user's own usage (governance-api scopes it to them). */
export const getMyUsage = (email: string, days: number) =>
  gov<UsageReport>(email, 'GET', `/v1/usage/me?days=${parsePeriod(days)}`);

/** Everyone's spend (Admins only; governance-api checks). */
export const getSpend = (admin: string, days: number) =>
  gov<UsageReport>(admin, 'GET', `/v1/admin/spend?days=${parsePeriod(days)}`);
