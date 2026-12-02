import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { APP_CONFIG, loadConfig } from '../src/config/config.module.js';
import { ERP_FETCH } from '../src/erp/erp.module.js';

const SECRET = 's'.repeat(40);
let erpUser = 'staff@example.com';
const erpFetch = vi.fn(async (input: string, _init?: RequestInit) => {
  const path = decodeURIComponent(new URL(input).pathname);
  if (path.endsWith('frappe.auth.get_logged_user')) return new Response(JSON.stringify({ message: erpUser }));
  if (path === '/api/resource/Sales Order') {
    return new Response(JSON.stringify({ data: [{ name: 'SO-5004', customer: 'Hurghada Marina', transaction_date: '2026-07-10', status: 'Completed', grand_total: 229003.2, per_delivered: 100, per_billed: 100, currency: 'EGP' }] }));
  }
  return new Response('{}', { status: 404 });
});
let app: INestApplication;
let base: string;

async function start(env: Record<string, string>) {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(APP_CONFIG).useValue(loadConfig({ MCP_SERVICE_SECRET: SECRET, ...env }))
    .overrideProvider(ERP_FETCH).useValue(erpFetch)
    .compile();
  const a = moduleRef.createNestApplication({ logger: false });
  await a.listen(0);
  return a;
}

beforeAll(async () => {
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true); // keep test output clean
  app = await start({});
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
  it('lists exactly the read-only tools', async () => {
    const tools = (await (await rpc('tools/list', {})).json()).result.tools;
    expect(tools.map((t: { name: string }) => t.name).sort()).toEqual([
      'erp_customer_balance', 'erp_get_sales_order', 'erp_list_invoices', 'erp_list_sales_orders', 'erp_low_stock',
    ]);
    for (const t of tools) expect(t.annotations.readOnlyHint).toBe(true);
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
