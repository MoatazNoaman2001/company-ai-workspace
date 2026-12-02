import { describe, expect, it, vi } from 'vitest';
import { buildListUrl, ErpClient, ErpError, likeContains } from './erp.client.js';
import { customerBalance, listInvoices, lowStock, resolveCustomer } from './erp.queries.js';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

/** A fake ERPNext: answers by doctype (path) and records every URL. */
function fakeErp(routes: Record<string, unknown | ((url: URL) => Response)>) {
  const calls: URL[] = [];
  const fetchFn = vi.fn(async (input: string, _init?: RequestInit) => {
    const url = new URL(input);
    calls.push(url);
    // "Customer/Nile Co" (one record) and "Customer" (list) share the "Customer" route.
    const key = decodeURIComponent(url.pathname.replace(/^\/api\/(resource|method)\//, '')).split('/')[0];
    const route = routes[key];
    if (route === undefined) return json({}, 404);
    return typeof route === 'function' ? (route as (u: URL) => Response)(url) : json(route);
  });
  return { erp: new ErpClient('user-token', 'http://erp:8080/', fetchFn), fetchFn, calls };
}

describe('buildListUrl', () => {
  it('encodes fields, filters, order, limit and parent', () => {
    const url = new URL(buildListUrl('http://erp', 'Item Reorder', {
      fields: ['parent'], filters: [['warehouse', '=', 'Cairo - DPV']], orderBy: 'parent asc', limit: 0, parent: 'Item',
    }));
    expect(url.pathname).toBe('/api/resource/Item%20Reorder');
    expect(JSON.parse(url.searchParams.get('filters')!)).toEqual([['warehouse', '=', 'Cairo - DPV']]);
    expect(url.searchParams.get('limit_page_length')).toBe('0');
    expect(url.searchParams.get('parent')).toBe('Item');
  });

  it('matches user text literally in LIKE filters', () => {
    expect(likeContains('50%_off')).toBe('%50\\%\\_off%');
  });
});

describe('ErpClient', () => {
  it('sends the user token, never anything else', async () => {
    const { erp, fetchFn } = fakeErp({ 'frappe.auth.get_logged_user': { message: 'Rana@X.example' } });
    expect(await erp.whoami()).toBe('rana@x.example');
    expect((fetchFn.mock.calls[0]![1]!.headers as Record<string, string>).Authorization).toBe('Bearer user-token');
  });

  it.each([
    [401, 'unauthorized'], [403, 'forbidden'], [404, 'not_found'], [417, 'invalid'], [500, 'upstream'],
  ])('maps HTTP %i to %s', async (status, kind) => {
    const { erp } = fakeErp({ 'Sales Invoice': () => json({ exc: 'internal details' }, status) });
    const err = await erp.list('Sales Invoice', { fields: ['name'] }).catch((e) => e);
    expect(err).toBeInstanceOf(ErpError);
    expect(err.kind).toBe(kind);
    expect(err.message).not.toContain('internal details');
  });
});

describe('resolveCustomer', () => {
  it('asks the user to choose when several customers match', async () => {
    const { erp } = fakeErp({ Customer: { data: [{ name: 'A', customer_name: 'Cairo Water' }, { name: 'B', customer_name: 'Cairo Towers' }] } });
    await expect(resolveCustomer(erp, 'cairo')).rejects.toThrow(/several customers: Cairo Water; Cairo Towers/);
  });
});

describe('lowStock', () => {
  it('flags lines where on hand minus reserved is below the reorder level', async () => {
    const { erp } = fakeErp({
      Bin: { data: [
        { item_code: 'CP-80', warehouse: 'Cairo - DPV', actual_qty: 12, reserved_qty: 6, projected_qty: 6 },
        { item_code: 'CP-50', warehouse: 'Cairo - DPV', actual_qty: 36, reserved_qty: 10, projected_qty: 26 },
      ] },
      'Item Reorder': { data: [
        { parent: 'CP-80', warehouse: 'Cairo - DPV', warehouse_reorder_level: 20, warehouse_reorder_qty: 40 },
        { parent: 'CP-50', warehouse: 'Cairo - DPV', warehouse_reorder_level: 20, warehouse_reorder_qty: 40 },
        { parent: 'SP-9', warehouse: 'Cairo - DPV', warehouse_reorder_level: 5, warehouse_reorder_qty: 10 },
      ] },
    });
    const out = await lowStock(erp, {});
    expect(out).toContain('2 item/warehouse line(s)');
    expect(out).toContain('CP-80 @ Cairo - DPV: available 6');
    expect(out).toContain('SP-9 @ Cairo - DPV: available 0'); // no stock row at all = 0
    expect(out).not.toContain('CP-50');
  });
});

describe('customerBalance', () => {
  const routes = {
    Customer: (url: URL) => url.pathname.endsWith('/Customer')
      ? json({ data: [{ name: 'Nile Co', customer_name: 'Nile Co' }] })
      : json({ data: { name: 'Nile Co', customer_name: 'Nile Co', customer_group: 'Gold', payment_terms: 'Net 30', credit_limits: [{ credit_limit: 100_000 }] } }),
    'Sales Order': { data: [{ name: 'SO-1', grand_total: 50_000, per_billed: 0, status: 'To Bill' }] },
  };

  it('adds unpaid invoices and unbilled orders and compares them to the credit limit', async () => {
    const { erp } = fakeErp({
      ...routes,
      'Sales Invoice': { data: [
        { name: 'INV-1', due_date: '2026-09-01', outstanding_amount: 40_000 },
        { name: 'INV-2', due_date: '2026-12-01', outstanding_amount: 20_000 },
      ] },
    });
    const out = await customerBalance(erp, { customer: 'Nile', asOf: '2026-10-31' });
    expect(out).toContain('Unpaid invoices: 60,000.00 EGP in 2 invoice(s); overdue as of 2026-10-31: 40,000.00 EGP');
    expect(out).toContain('INV-1 due 2026-09-01 (60 days overdue)');
    expect(out).toContain('Exposure: 110,000.00 EGP (110% of limit) - OVER the credit limit');
  });

  it('still answers, and says so, when the user may not read invoices', async () => {
    const { erp } = fakeErp({ ...routes, 'Sales Invoice': () => json({}, 403) });
    const out = await customerBalance(erp, { customer: 'Nile', asOf: '2026-10-31' });
    expect(out).toContain('do not have permission to read Sales Invoices');
    expect(out).toContain('Exposure is incomplete');
  });
});

describe('listInvoices', () => {
  it('gives exact counts per status so the model does not have to count', async () => {
    const { erp } = fakeErp({
      'Sales Invoice': { data: [
        { name: 'INV-1', customer: 'A', posting_date: '2026-10-01', due_date: '2026-11-01', grand_total: 100, outstanding_amount: 0, status: 'Paid', currency: 'EGP' },
        { name: 'INV-2', customer: 'B', posting_date: '2026-09-01', due_date: '2026-10-01', grand_total: 200, outstanding_amount: 200, status: 'Overdue', currency: 'EGP' },
        { name: 'INV-3', customer: 'C', posting_date: '2026-08-01', due_date: '2026-09-01', grand_total: 300, outstanding_amount: 150, status: 'Overdue', currency: 'EGP' },
      ] },
    });
    const out = await listInvoices(erp, { unpaidOnly: false, limit: 30 });
    expect(out).toContain('3 invoice(s); outstanding on these: 350.00 EGP');
    expect(out).toContain('Paid 1 (total 100.00, outstanding 0.00); Overdue 2 (total 500.00, outstanding 350.00)');
  });
});
