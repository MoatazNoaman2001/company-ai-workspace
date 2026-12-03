import { Inject, Injectable } from '@nestjs/common';
import type { Config } from '../core/config.js';
import type { Db } from '../core/db.js';
import { APP_CONFIG, CLOCK, DB, HTTP_FETCH, type Clock, type FetchFn } from '../core/tokens.js';

export interface HealthCheck {
  name: string;
  role: string;
  ok: boolean;
  ms: number;
  detail: string;
}

const DAY = 86_400_000;
const HEALTH_TIMEOUT_MS = 4000;

/** Admin read models: an overview of activity, and the health of the services around governance-api. */
@Injectable()
export class AdminService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CLOCK) private readonly now: Clock,
    @Inject(APP_CONFIG) private readonly cfg: Config,
    @Inject(HTTP_FETCH) private readonly fetchFn: FetchFn,
  ) {}

  async overview() {
    const now = this.now().getTime();
    const since30 = new Date(now - 30 * DAY);
    const since7 = new Date(now - 7 * DAY);
    const [approvals, tools, users, connections, daily, stuck] = await Promise.all([
      this.db.query<{ status: string; n: string }>(
        'SELECT status, count(*) AS n FROM approval_requests WHERE created_at >= $1 GROUP BY status', [since30]),
      this.db.query<{ connector: string; outcome: string; n: string; avg_ms: string | null }>(
        `SELECT connector, outcome, count(*) AS n, round(avg(duration_ms)) AS avg_ms FROM audit_events
          WHERE kind = 'tool_call' AND ts >= $1 GROUP BY connector, outcome ORDER BY connector, outcome`, [since7]),
      this.db.query<{ n: string }>(
        `SELECT count(DISTINCT actor_email) AS n FROM audit_events WHERE kind = 'tool_call' AND ts >= $1`, [since7]),
      this.db.query<{ connector: string; n: string }>('SELECT connector, count(*) AS n FROM connector_credentials GROUP BY connector'),
      this.db.query<{ day: string; ok: string; failed: string }>(
        `SELECT to_char(ts AT TIME ZONE 'Africa/Cairo', 'YYYY-MM-DD') AS day,
                count(*) FILTER (WHERE outcome = 'ok') AS ok, count(*) FILTER (WHERE outcome <> 'ok') AS failed
           FROM audit_events WHERE kind = 'tool_call' AND ts >= $1 GROUP BY 1 ORDER BY 1`, [since7]),
      // Pending requests that will expire within 6 hours: someone should look at them now.
      this.db.query<{ n: string }>(
        `SELECT count(*) AS n FROM approval_requests WHERE status = 'pending' AND expires_at <= $1`, [new Date(now + 6 * 3600_000)]),
    ]);
    return {
      approvals30d: Object.fromEntries(approvals.rows.map((r) => [r.status, Number(r.n)])),
      toolCalls7d: tools.rows.map((r) => ({ connector: r.connector, outcome: r.outcome, count: Number(r.n), avgMs: r.avg_ms === null ? null : Number(r.avg_ms) })),
      activeUsers7d: Number(users.rows[0]?.n ?? 0),
      vaultConnections: Object.fromEntries(connections.rows.map((r) => [r.connector, Number(r.n)])),
      toolCallsByDay7d: daily.rows.map((r) => ({ day: r.day, ok: Number(r.ok), failed: Number(r.failed) })),
      pendingExpiringSoon: Number(stuck.rows[0]?.n ?? 0),
    };
  }

  /** Each dependency checked from inside the network, in parallel, with a short timeout. Never throws. */
  async health(): Promise<{ checkedAt: Date; checks: HealthCheck[] }> {
    const http = (name: string, role: string, url: string) => this.check(name, role, async () => {
      const res = await this.fetchFn(url, { signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return `HTTP ${res.status}`;
    });
    const base = (u: string) => u.replace(/\/$/, '');
    const checks = await Promise.all([
      this.check('governance-db', 'Approvals, audit log, token vault', async () => {
        await this.db.query('SELECT 1');
        return 'query ok';
      }),
      http('librechat', 'Chat', `${base(this.cfg.LIBRECHAT_INTERNAL_URL)}/health`),
      http('mcp-google', 'Google Drive connector', `${base(this.cfg.MCP_GOOGLE_URL)}/health`),
      http('mcp-erpnext', 'ERPNext connector', `${base(this.cfg.MCP_ERPNEXT_URL)}/health`),
      http('erpnext', 'ERP system', `${base(this.cfg.ERP_URL)}/api/method/ping`),
    ]);
    return { checkedAt: this.now(), checks };
  }

  private async check(name: string, role: string, fn: () => Promise<string>): Promise<HealthCheck> {
    const started = Date.now();
    try {
      const detail = await Promise.race([
        fn(),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), HEALTH_TIMEOUT_MS)),
      ]);
      return { name, role, ok: true, ms: Date.now() - started, detail };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'failed';
      // Only short, generic reasons: no stack traces or internal addresses.
      const detail = /timeout|abort/i.test(msg) ? 'no answer (timeout)' : /^HTTP \d+$/.test(msg) ? msg : 'not reachable';
      return { name, role, ok: false, ms: Date.now() - started, detail };
    }
  }
}
