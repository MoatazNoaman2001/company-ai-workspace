import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { APP_CONFIG, loadConfig } from '../src/config/config.module.js';
import { ERP_FETCH } from '../src/erp/erp.module.js';
import { GOV_FETCH } from '../src/governance/governance.service.js';

const SECRET = 's'.repeat(40);
let erpUser = 'staff@example.com';
const erpFetch = vi.fn(async (input: string, _init?: RequestInit) => {
  const path = decodeURIComponent(new URL(input).pathname);
  if (path.endsWith('frappe.auth.get_logged_user')) return new Response(JSON.stringify({ message: erpUser }));
  if (path === '/api/resource/Sales Order') {
    return new Response(JSON.stringify({ data: [{ name: 'SO-5004', customer: 'Hurghada Marina', transaction_date: '2026-07-10', status: 'Completed', grand_total: 229003.2, per_delivered: 100, per_billed: 100, currency: 'EGP' }] }));
  }
  const j = (b: unknown) => new Response(JSON.stringify(b));
  if (path === '/api/resource/Customer') return j({ data: [{ name: 'Nile Co', customer_name: 'Nile Co' }] });
  if (path === '/api/resource/Customer/Nile Co') return j({ data: { name: 'Nile Co', customer_name: 'Nile Co', customer_group: 'Gold' } });
  if (path === '/api/resource/Item') {
    const f = new URL(input).searchParams.get('filters')!;
    return j({ data: f.includes('"item_code","=","CP-50"') ? [{ item_code: 'CP-50', item_name: 'Centrifugal Pump 50' }] : f.includes('Seal') ? [{ item_code: 'SP-9', item_name: 'Seal Kit' }] : [] });
  }
  if (path === '/api/resource/Company') return j({ data: [{ name: 'Delta Pumps' }] });
  if (path.endsWith('get_item_details.get_item_details')) {
    const ctx = JSON.parse(String(_init?.body)).ctx as { item_code: string; company: string };
    expect(ctx.company).toBe('Delta Pumps');
    return j({ message: { price_list_rate: { 'CP-50': 10000, 'SP-9': 250 }[ctx.item_code], item_name: ctx.item_code } });
  }
  return new Response('{}', { status: 404 });
});
/** A fake governance-api: records approval requests. */
let govAnswer: () => Response = () => new Response(JSON.stringify({ id: 'req-1', status: 'pending', confirmUrl: 'https://dash.example/actions/req-1', expiresAt: '2026-12-03T10:00:00Z' }), { status: 201 });
const govFetch = vi.fn(async (_input: string, _init?: RequestInit) => govAnswer());
let app: INestApplication;
let base: string;

async function start(env: Record<string, string>) {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(APP_CONFIG).useValue(loadConfig({ MCP_SERVICE_SECRET: SECRET, ...env }))
    .overrideProvider(ERP_FETCH).useValue(erpFetch)
    .overrideProvider(GOV_FETCH).useValue(govFetch)
    .compile();
  const a = moduleRef.createNestApplication({ logger: false });
  await a.listen(0);
  return a;
}

beforeAll(async () => {
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true); // keep test output clean
  app = await start({ GOVERNANCE_URL: 'http://governance-api:8080', GOV_MCP_SECRET: 'g'.repeat(40) });
  base = (await app.getUrl()).replace('[::1]', '127.0.0.1');
});
afterAll(() => app.close());
beforeEach(() => { erpUser = 'staff@example.com'; });

function rpc(method: string, params: unknown, headers: Record<string, string> = {}, url = base) {
  return fetch(`${url}/mcp`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      'x-service-secret': SECRET,
      authorization: 'Bearer erp-user-token',
      'x-user-email': 'Staff@Example.com',
      ...headers,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
}

describe('request guard', () => {
  it('rejects callers without the service secret (403)', async () => {
    expect((await rpc('tools/list', {}, { 'x-service-secret': 'wrong' })).status).toBe(403);
  });

  it('answers 401 with WWW-Authenticate when the user token is missing, so LibreChat starts OAuth', async () => {
    const res = await rpc('tools/list', {}, { authorization: '' });
    expect(res.status).toBe(401);
    expect(res.headers.get('www-authenticate')).toMatch(/^Bearer/);
  });

  it('allows only POST on /mcp', async () => {
    expect((await fetch(`${base}/mcp`)).status).toBe(405);
  });
});

describe('MCP over HTTP', () => {
  it('lists the read tools and the one write tool, annotated as such', async () => {
    const tools = (await (await rpc('tools/list', {})).json()).result.tools as { name: string; annotations: { readOnlyHint: boolean } }[];
    expect(tools.map((t) => t.name).sort()).toEqual([
      'erp_create_quotation', 'erp_customer_balance', 'erp_get_sales_order', 'erp_list_invoices', 'erp_list_sales_orders', 'erp_low_stock',
    ]);
    for (const t of tools) expect(t.annotations.readOnlyHint).toBe(t.name !== 'erp_create_quotation');
  });

  it('runs a tool with the caller token', async () => {
    const body = await (await rpc('tools/call', { name: 'erp_list_sales_orders', arguments: { status: 'Completed' } })).json();
    expect(body.result.content[0].text).toContain('SO-5004 | Hurghada Marina');
    expect((erpFetch.mock.calls.at(-1)![1]!.headers as Record<string, string>).Authorization).toBe('Bearer erp-user-token');
  });

  it('refuses when the ERPNext account is someone else (identity rule)', async () => {
    erpUser = 'someone.else@example.com';
    const body = await (await rpc('tools/call', { name: 'erp_list_sales_orders', arguments: {} })).json();
    expect(body.result.isError).toBe(true);
    expect(body.result.content[0].text).toMatch(/not your account/);
  });

  it('allows a different ERPNext account only when the demo setting turns the rule off', async () => {
    const demo = await start({ ERP_REQUIRE_MATCHING_EMAIL: 'false' });
    try {
      erpUser = 'rana.fathy@deltapv.example';
      const url = (await demo.getUrl()).replace('[::1]', '127.0.0.1');
      const body = await (await rpc('tools/call', { name: 'erp_list_sales_orders', arguments: {} }, {}, url)).json();
      expect(body.result.isError).toBeFalsy();
    } finally {
      await demo.close();
    }
  });

  it('rejects invalid arguments before calling ERPNext', async () => {
    const before = erpFetch.mock.calls.length;
    const body = await (await rpc('tools/call', { name: 'erp_list_sales_orders', arguments: { fromDate: '31/10/2026' } })).json();
    expect(body.result?.isError ?? Boolean(body.error)).toBe(true);
    expect(erpFetch.mock.calls.length).toBe(before);
  });
});

describe('erp_create_quotation (BRD rule 6: queue, never write)', () => {
  const ask = (args: unknown) => rpc('tools/call', { name: 'erp_create_quotation', arguments: args }).then((r) => r.json());

  it('prices from ERPNext, applies the policy discount, and only queues an approval request', async () => {
    govFetch.mockClear();
    const before = erpFetch.mock.calls.length;
    const body = await ask({ customer: 'Nile', items: [{ item: 'CP-50', qty: 3 }, { item: 'Seal', qty: 20, discountPercent: 5 }] });
    const text = body.result.content[0].text as string;
    expect(body.result.isError).toBeFalsy();
    expect(text).toMatch(/^NOT created yet/);
    expect(text).toContain('CP-50 Centrifugal Pump 50 | qty 3 | list 10,000.00 | discount 7% (policy allows 7%)');
    expect(text).toContain('https://dash.example/actions/req-1');
    // ERPNext was only read: GETs, plus its read-only pricing method. No document was written.
    for (const [url, init] of erpFetch.mock.calls.slice(before)) {
      if ((init?.method ?? 'GET') !== 'GET') expect(String(url)).toMatch(/get_item_details\.get_item_details$/);
    }

    const [url, init] = govFetch.mock.calls[0];
    expect(url).toBe('http://governance-api:8080/v1/approvals');
    const headers = init!.headers as Record<string, string>;
    expect(headers['x-service-name']).toBe('mcp');
    expect(headers['x-actor-email']).toBe('staff@example.com');
    const sent = JSON.parse(String(init!.body));
    expect(sent).toMatchObject({ connector: 'erpnext', action: 'create_quotation', target: { system: 'erpnext', type: 'Quotation' } });
    expect(sent.payload).toMatchObject({
      customer: 'Nile Co', company: 'Delta Pumps', tier: 'Gold',
      lines: [
        { itemCode: 'CP-50', qty: 3, listPrice: 10000, discountPercent: 7 },
        { itemCode: 'SP-9', qty: 20, listPrice: 250, discountPercent: 5 },
      ],
    });
  });

  it('relays a policy refusal word for word', async () => {
    govAnswer = () => new Response(JSON.stringify({ error: { code: 'policy_refused', message: 'CP-50: 20% discount is above the 7% allowed.' } }), { status: 422 });
    try {
      const body = await ask({ customer: 'Nile', items: [{ item: 'CP-50', qty: 3, discountPercent: 20 }] });
      expect(body.result.isError).toBe(true);
      expect(body.result.content[0].text).toBe('CP-50: 20% discount is above the 7% allowed.');
    } finally {
      govAnswer = () => new Response(JSON.stringify({ id: 'req-1', status: 'pending', expiresAt: 'x' }), { status: 201 });
    }
  });

  it('says so when an item cannot be found', async () => {
    const body = await ask({ customer: 'Nile', items: [{ item: 'Unicorn', qty: 1 }] });
    expect(body.result.content[0].text).toMatch(/No item matching "Unicorn"/);
  });
});
