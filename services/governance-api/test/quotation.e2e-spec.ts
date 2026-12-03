import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { loadConfig } from '../src/core/config.js';
import { migrate } from '../src/core/migrations.js';
import { APP_CONFIG, CLOCK, DB, HTTP_FETCH } from '../src/core/tokens.js';
import { FakeErp } from './fake-erp.js';
import { createTestDb } from './pglite.js';

// The real erpnext/create_quotation handler + vault, end to end, against a fake ERPNext.
const MCP = 'm'.repeat(40);
const DASH = 'd'.repeat(40);
const ALICE = 'alice@example.com';
const BOB = 'bob@example.com';

let erp: FakeErp;
let clock: Date;
let db: Awaited<ReturnType<typeof createTestDb>>;
let app: INestApplication;
let base: string;

beforeAll(async () => {
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  db = await createTestDb();
  await migrate(db);
  const cfg = loadConfig({
    DATABASE_URL: 'unused', GOV_MCP_SECRET: MCP, GOV_DASHBOARD_SECRET: DASH, MVP_SELF_CONFIRM_LIMIT: '50000',
    DASHBOARD_URL: 'https://dash.example', SWEEP_INTERVAL_MS: '0', VAULT_KEYS: `1:${Buffer.alloc(32, 3).toString('base64')}`,
    ERP_PUBLIC_URL: 'https://erp.example', GOV_ERP_CLIENT_ID: 'gov-client', GOV_ERP_CLIENT_SECRET: 'gov-secret',
  });
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(APP_CONFIG).useValue(cfg)
    .overrideProvider(DB).useValue(db)
    .overrideProvider(CLOCK).useValue(() => clock)
    .overrideProvider(HTTP_FETCH).useValue((i: string, init?: RequestInit) => erp.fetch(i, init))
    .compile();
  app = moduleRef.createNestApplication({ logger: false });
  await app.listen(0);
  base = (await app.getUrl()).replace('[::1]', '127.0.0.1');
});
afterAll(async () => {
  await app.close();
});
beforeEach(async () => {
  clock = new Date('2026-12-02T10:00:00Z');
  erp = new FakeErp();
  await db.exec('DELETE FROM connector_credentials; DELETE FROM oauth_states;');
});

function call(method: string, path: string, opts: { as?: 'mcp' | 'dashboard'; actor?: string; body?: unknown } = {}) {
  const as = opts.as ?? 'dashboard';
  return fetch(base + path, {
    method,
    headers: {
      'content-type': 'application/json', 'x-service-name': as, 'x-service-secret': as === 'mcp' ? MCP : DASH,
      'x-actor-email': opts.actor ?? ALICE,
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  }).then(async (r) => ({ status: r.status, body: await r.json() }));
}

async function connect(actor = ALICE) {
  const start = await call('POST', '/v1/connections/erpnext/start', { actor });
  const { code, state } = erp.approve(start.body.authorizeUrl);
  expect((await call('POST', '/v1/connections/erpnext/complete', { actor, body: { code, state } })).status).toBe(200);
}

const line = (itemCode: string, qty: number, listPrice: number, discountPercent: number) =>
  ({ itemCode, itemName: itemCode, qty, listPrice, discountPercent });

/** What mcp-erpnext sends when the user asks for a quotation. */
function request(lines = [line('CP-50', 3, 10_000, 7)], extra: Record<string, unknown> = {}) {
  return call('POST', '/v1/approvals', {
    as: 'mcp',
    body: {
      connector: 'erpnext', action: 'create_quotation', target: { system: 'erpnext', type: 'Quotation', version: 'ignored' },
      summary: 'Quotation for Nile Co', payload: { customer: 'Nile Co', customerName: 'Nile Co', company: 'Delta Pumps', tier: 'Gold', validTill: '2026-12-31', lines, ...extra },
    },
  });
}

const confirm = (id: string, actor = ALICE) => call('POST', `/v1/approvals/${id}/decision`, { actor, body: { decision: 'approve' } });

describe('erpnext/create_quotation risk (pricing policy)', () => {
  it('a quotation within policy and under 50,000 EGP net is low risk and waits for confirmation', async () => {
    const { status, body } = await request();
    expect(status).toBe(201);
    expect(body).toMatchObject({ status: 'pending', riskLevel: 'low' });
    expect(erp.quotations).toHaveLength(0);
    // The freshness version is computed by governance-api from the payload, not taken from the caller.
    const row = await db.query<{ target_version: string }>('SELECT target_version FROM approval_requests WHERE id = $1', [body.id]);
    expect(row.rows[0].target_version).toBe('tier=Gold;CP-50=10000.00');
    // What the confirm page shows is computed by governance-api from the payload.
    expect(body.after).toEqual({
      kind: 'quotation', customer: 'Nile Co', tier: 'Gold', validTill: '2026-12-31', currency: 'EGP', vatRate: 14,
      lines: [{ itemCode: 'CP-50', itemName: 'CP-50', qty: 3, listPrice: 10_000, discountPercent: 7, policyMaxDiscount: 7, rate: 9300, net: 27_900 }],
      listTotal: 30_000, discountTotal: 2100, net: 27_900, vat: 3906, total: 31_806,
    });
  });

  it('ignores a misleading "after" from the caller', async () => {
    const res = await call('POST', '/v1/approvals', {
      as: 'mcp',
      body: {
        connector: 'erpnext', action: 'create_quotation', target: { system: 'erpnext' }, summary: 's',
        payload: { customer: 'Nile Co', customerName: 'Nile Co', company: 'Delta Pumps', tier: 'Gold', validTill: '2026-12-31', lines: [line('CP-50', 3, 10_000, 7)] },
        after: { total: 1 },
      },
    });
    expect(res.body.after.total).toBe(31_806);
  });

  it('/v1/me tells the dashboard who is an Admin', async () => {
    expect((await call('GET', '/v1/me')).body).toEqual({ email: ALICE, isAdmin: false });
    expect((await call('GET', '/v1/me', { as: 'mcp' })).status).toBe(403);
  });

  it('refuses a discount above the allowance (Sales Director) with the reason', async () => {
    const { status, body } = await request([line('CP-50', 3, 10_000, 10)]);
    expect(status).toBe(422);
    expect(body.error.message).toMatch(/10% discount is above the 7% allowed .* Sales Director/);
  });

  it('refuses net above 50,000 EGP (department approver) and above 250,000 (Finance)', async () => {
    const mid = await request([line('CP-50', 6, 10_000, 7)]); // net 55,800
    expect(mid.body.error.message).toMatch(/55,800.00 EGP is above 50,000.00 EGP/);
    const big = await request([line('CP-50', 30, 10_000, 0)]);
    expect(big.body.error.message).toMatch(/Finance Manager/);
  });
});

describe('confirming', () => {
  it('without a vault connection: refused, and the request stays pending', async () => {
    const { body } = await request();
    const res = await confirm(body.id);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('not_connected');
    expect(res.body.error.message).toMatch(/My connections/);
    expect((await call('GET', `/v1/approvals/${body.id}`)).body.status).toBe('pending');
  });

  it('after connecting: creates a draft quotation in ERPNext as the requester, with the confirmed lines', async () => {
    await connect();
    const { body } = await request([line('CP-50', 3, 10_000, 7), line('SP-9', 20, 250, 10)]);
    const res = await confirm(body.id);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('executed');
    expect(res.body.result).toMatchObject({
      quotation: 'SAL-QTN-2026-00001', status: 'Draft', matchesConfirmed: true,
      link: 'https://erp.example/app/quotation/SAL-QTN-2026-00001',
    });
    expect(erp.quotations).toHaveLength(1);
    const q = erp.quotations[0];
    expect(q.by).toBe(ALICE); // the requester's own ERPNext token, not a service account
    expect(q.body).toMatchObject({
      quotation_to: 'Customer', party_name: 'Nile Co', company: 'Delta Pumps', valid_till: '2026-12-31', disable_rounded_total: 1,
      taxes: [{ charge_type: 'On Net Total', account_head: 'VAT 14% - DPV', rate: 14 }],
    });
    expect(q.body.items).toEqual([
      { item_code: 'CP-50', qty: 3, price_list_rate: 10_000, discount_percentage: 7, rate: 9300 },
      { item_code: 'SP-9', qty: 20, price_list_rate: 250, discount_percentage: 10, rate: 225 },
    ]);
  });

  it('marks the request stale when a list price or the customer tier changed', async () => {
    await connect();
    const { body } = await request();
    erp.prices['CP-50'] = 11_000;
    const res = await confirm(body.id);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('stale');
    expect(erp.quotations).toHaveLength(0);

    erp.prices['CP-50'] = 10_000;
    const second = await request();
    erp.tiers['Nile Co'] = 'Bronze';
    expect((await confirm(second.body.id)).body.error.code).toBe('stale');
  });

  it('ERPNext permission errors fail the request with ERPNext\'s reason', async () => {
    await connect();
    erp.allowed[ALICE] = ['Other Co'];
    const { body } = await request();
    // Tier/price reads are allowed in this fake; the create is not.
    const res = await confirm(body.id);
    expect(res.status).toBe(502);
    expect(res.body.error.message).toMatch(/do not have permission.*Not permitted for Customer Nile Co/);
    expect((await call('GET', `/v1/approvals/${body.id}`)).body.status).toBe('failed');
  });

  it('only the requester can confirm', async () => {
    await connect();
    const { body } = await request();
    expect((await confirm(body.id, BOB)).status).toBe(404);
    expect(erp.quotations).toHaveLength(0);
  });
});
