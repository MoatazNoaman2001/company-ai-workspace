import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { loadConfig } from '../src/core/config.js';
import { migrate } from '../src/core/migrations.js';
import { APP_CONFIG, CLOCK, DB, HTTP_FETCH } from '../src/core/tokens.js';
import { FakeErp } from './fake-erp.js';
import { createTestDb } from './pglite.js';

const MCP = 'm'.repeat(40);
const DASH = 'd'.repeat(40);
const ALICE = 'alice@example.com';
const ADMIN = 'admin@example.com';

let erp: FakeErp;
/** Health answers per host (health paths only); anything else goes to the fake ERPNext. */
let health: Record<string, () => Promise<Response>>;
let db: Awaited<ReturnType<typeof createTestDb>>;
let app: INestApplication;
let base: string;
const clock = new Date('2026-12-03T10:00:00Z');

beforeAll(async () => {
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  db = await createTestDb();
  await migrate(db);
  const cfg = loadConfig({
    DATABASE_URL: 'unused', GOV_MCP_SECRET: MCP, GOV_DASHBOARD_SECRET: DASH, ADMIN_EMAILS: ADMIN,
    DASHBOARD_URL: 'https://dash.example', SWEEP_INTERVAL_MS: '0', VAULT_KEYS: `1:${Buffer.alloc(32, 5).toString('base64')}`,
    ERP_PUBLIC_URL: 'https://erp.example', GOV_ERP_CLIENT_ID: 'gov-client', GOV_ERP_CLIENT_SECRET: 'gov-secret',
  });
  const fetchFn = (input: string, init?: RequestInit) => {
    const u = new URL(input);
    const h = u.pathname === '/health' || u.pathname === '/api/method/ping' ? health[u.hostname] : undefined;
    return h ? h() : erp.fetch(input, init);
  };
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(APP_CONFIG).useValue(cfg)
    .overrideProvider(DB).useValue(db)
    .overrideProvider(CLOCK).useValue(() => clock)
    .overrideProvider(HTTP_FETCH).useValue(fetchFn)
    .compile();
  app = moduleRef.createNestApplication({ logger: false });
  await app.listen(0);
  base = (await app.getUrl()).replace('[::1]', '127.0.0.1');
});
afterAll(async () => {
  await app.close();
});
beforeEach(async () => {
  erp = new FakeErp();
  const ok = async () => new Response('{"status":"ok"}');
  health = { 'api': ok, 'mcp-google': ok, 'mcp-erpnext': ok, 'erpnext': ok };
  await db.exec('DELETE FROM connector_credentials; DELETE FROM oauth_states;');
});

function call(method: string, path: string, opts: { as?: 'mcp' | 'dashboard'; actor?: string; body?: unknown } = {}) {
  const as = opts.as ?? 'dashboard';
  return fetch(base + path, {
    method,
    headers: {
      'content-type': 'application/json', 'x-service-name': as, 'x-service-secret': as === 'mcp' ? MCP : DASH,
      'x-actor-email': opts.actor ?? ADMIN,
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  }).then(async (r) => ({ status: r.status, body: await r.json() }));
}

async function connect(actor: string) {
  erp.user = actor;
  const start = await call('POST', '/v1/connections/erpnext/start', { actor });
  const { code, state } = erp.approve(start.body.authorizeUrl);
  expect((await call('POST', '/v1/connections/erpnext/complete', { actor, body: { code, state } })).status).toBe(200);
}

describe('admin routes are Admin only, dashboard only', () => {
  for (const path of ['/v1/admin/overview', '/v1/admin/health', '/v1/admin/connections']) {
    it(`${path}`, async () => {
      expect((await call('GET', path, { actor: ALICE })).status).toBe(403);
      expect((await call('GET', path, { as: 'mcp' })).status).toBe(403);
      expect((await call('GET', path)).status).toBe(200);
    });
  }
});

describe('overview', () => {
  it('counts tool calls, active users and vault connections', async () => {
    await call('POST', '/v1/audit/tool-calls', { as: 'mcp', actor: ALICE, body: { connector: 'erpnext', tool: 'erp_list_invoices', outcome: 'ok', durationMs: 100 } });
    await call('POST', '/v1/audit/tool-calls', { as: 'mcp', actor: ALICE, body: { connector: 'erpnext', tool: 'erp_list_invoices', outcome: 'ok', durationMs: 300 } });
    await connect(ALICE);
    const { body } = await call('GET', '/v1/admin/overview');
    expect(body.toolCalls7d).toContainEqual({ connector: 'erpnext', outcome: 'ok', count: 2, avgMs: 200 });
    expect(body.activeUsers7d).toBe(1);
    expect(body.vaultConnections).toEqual({ erpnext: 1 });
    expect(body.toolCallsByDay7d).toEqual([{ day: '2026-12-03', ok: 2, failed: 0 }]);
    expect(body.pendingExpiringSoon).toBe(0);
  });
});

describe('health', () => {
  it('reports every dependency, with short generic reasons for failures', async () => {
    health['mcp-google'] = async () => new Response('', { status: 503 });
    health['erpnext'] = async () => { throw new Error('connect ECONNREFUSED 172.18.0.9:8080'); };
    const { body } = await call('GET', '/v1/admin/health');
    const by = Object.fromEntries(body.checks.map((c: { name: string }) => [c.name, c]));
    expect(Object.keys(by).sort()).toEqual(['erpnext', 'governance-db', 'librechat', 'mcp-erpnext', 'mcp-google']);
    expect(by['governance-db']).toMatchObject({ ok: true });
    expect(by['mcp-erpnext']).toMatchObject({ ok: true, detail: 'HTTP 200' });
    expect(by['mcp-google']).toMatchObject({ ok: false, detail: 'HTTP 503' });
    expect(by['erpnext']).toMatchObject({ ok: false, detail: 'not reachable' });
    expect(JSON.stringify(body)).not.toContain('172.18');
  });
});

describe('connections (FR-13)', () => {
  it('lists every stored connection without tokens, and revokes one user\'s connector', async () => {
    await connect(ALICE);
    const list = await call('GET', '/v1/admin/connections');
    expect(list.body.items).toEqual([expect.objectContaining({ user: ALICE, connector: 'erpnext', externalUser: ALICE })]);
    expect(JSON.stringify(list.body)).not.toMatch(/AT-|RT-|secret/);

    const res = await call('DELETE', `/v1/admin/users/${ALICE}/connections/erpnext`);
    expect(res.body).toEqual({ user: ALICE, connector: 'erpnext', removed: true });
    expect(erp.revoked).toHaveLength(2);
    expect((await call('GET', '/v1/admin/connections')).body.items).toEqual([]);
    expect((await call('DELETE', `/v1/admin/users/${ALICE}/connections/erpnext`, { actor: ALICE })).status).toBe(403);
  });
});
