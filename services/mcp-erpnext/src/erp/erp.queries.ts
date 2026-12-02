import { ErpError, likeContains, type ErpClient, type Filter } from './erp.client.js';

export const SALES_ORDER_STATUSES = [
  'Draft', 'On Hold', 'To Deliver and Bill', 'To Bill', 'To Deliver', 'Completed', 'Cancelled', 'Closed',
] as const;

const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const qty = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 3 });

interface CustomerRow { name: string; customer_name: string }

/** Resolves free text to exactly one customer the user can see; lists candidates when ambiguous. */
export async function resolveCustomer(erp: ErpClient, text: string): Promise<CustomerRow> {
  const rows = await erp.list<CustomerRow>('Customer', {
    fields: ['name', 'customer_name'], filters: [['customer_name', 'like', likeContains(text)]], limit: 10,
  });
  const exact = rows.find((r) => r.customer_name.toLowerCase() === text.toLowerCase() || r.name === text);
  if (exact) return exact;
  if (rows.length === 1) return rows[0];
  if (!rows.length) throw new ErpError('not_found', `No customer matching "${text}" that you can see in ERPNext.`);
  throw new ErpError('invalid', `"${text}" matches several customers: ${rows.map((r) => r.customer_name).join('; ')}. Say which one.`);
}

// ---------------------------------------------------------------------------
interface SalesOrderRow {
  name: string; customer: string; transaction_date: string; delivery_date: string; status: string;
  grand_total: number; per_delivered: number; per_billed: number; currency: string;
}

export async function listSalesOrders(
  erp: ErpClient,
  p: { status?: string; customer?: string; fromDate?: string; toDate?: string; limit: number },
): Promise<string> {
  const filters: Filter[] = [];
  if (p.status) filters.push(['status', '=', p.status]);
  if (p.customer) filters.push(['customer', '=', (await resolveCustomer(erp, p.customer)).name]);
  if (p.fromDate) filters.push(['transaction_date', '>=', p.fromDate]);
  if (p.toDate) filters.push(['transaction_date', '<=', p.toDate]);
  const rows = await erp.list<SalesOrderRow>('Sales Order', {
    fields: ['name', 'customer', 'transaction_date', 'delivery_date', 'status', 'grand_total', 'per_delivered', 'per_billed', 'currency'],
    filters, orderBy: 'transaction_date desc', limit: p.limit,
  });
  if (!rows.length) return 'No sales orders match, among the orders you can see in ERPNext.';
  const total = rows.reduce((s, r) => s + r.grand_total, 0);
  return [
    `${rows.length} sales order(s)${rows.length === p.limit ? ` (first ${p.limit}; narrow the filters for more)` : ''}, total ${money(total)} ${rows[0].currency} incl. VAT:`,
    ...rows.map((r) => `- ${r.name} | ${r.customer} | ${r.transaction_date} | ${r.status} | ${money(r.grand_total)} ${r.currency} | delivered ${Math.round(r.per_delivered)}% | billed ${Math.round(r.per_billed)}%`),
  ].join('\n');
}

// ---------------------------------------------------------------------------
interface SalesOrderDoc extends SalesOrderRow {
  net_total: number; total_taxes_and_charges: number;
  items: { item_code: string; item_name: string; qty: number; price_list_rate: number; discount_percentage: number; rate: number; amount: number; delivered_qty: number }[];
}

export async function getSalesOrder(erp: ErpClient, name: string): Promise<string> {
  const so = await erp.get<SalesOrderDoc>('Sales Order', name);
  return [
    `Sales order ${so.name}: ${so.customer}, ordered ${so.transaction_date}, status ${so.status}`,
    `Net ${money(so.net_total)} + VAT ${money(so.total_taxes_and_charges)} = ${money(so.grand_total)} ${so.currency}; delivered ${Math.round(so.per_delivered)}%, billed ${Math.round(so.per_billed)}%`,
    'Lines:',
    ...so.items.map((i) => `- ${i.item_code} ${i.item_name} | qty ${qty(i.qty)} (delivered ${qty(i.delivered_qty)}) | list ${money(i.price_list_rate)} | discount ${i.discount_percentage}% | rate ${money(i.rate)} | amount ${money(i.amount)}`),
  ].join('\n');
}

// ---------------------------------------------------------------------------
interface BinRow { item_code: string; warehouse: string; actual_qty: number; reserved_qty: number; projected_qty: number }
interface ReorderRow { parent: string; warehouse: string; warehouse_reorder_level: number; warehouse_reorder_qty: number }

/** Lines where available stock (on hand - reserved for open orders) is below the warehouse reorder level. */
export async function lowStock(erp: ErpClient, p: { warehouse?: string }): Promise<string> {
  const whFilter: Filter[] = p.warehouse ? [['warehouse', 'like', likeContains(p.warehouse)]] : [];
  const [bins, levels] = await Promise.all([
    erp.list<BinRow>('Bin', { fields: ['item_code', 'warehouse', 'actual_qty', 'reserved_qty', 'projected_qty'], filters: whFilter, limit: 0 }),
    erp.list<ReorderRow>('Item Reorder', {
      fields: ['parent', 'warehouse', 'warehouse_reorder_level', 'warehouse_reorder_qty'], filters: whFilter, parent: 'Item', limit: 0,
    }),
  ]);
  const stock = new Map(bins.map((b) => [`${b.item_code}|${b.warehouse}`, b]));
  const low = levels
    .map((l) => {
      const b = stock.get(`${l.parent}|${l.warehouse}`);
      const onHand = b?.actual_qty ?? 0;
      const reserved = b?.reserved_qty ?? 0;
      return { ...l, onHand, reserved, available: onHand - reserved };
    })
    .filter((l) => l.available < l.warehouse_reorder_level)
    .sort((a, b) => a.available - a.warehouse_reorder_level - (b.available - b.warehouse_reorder_level));
  const scope = p.warehouse ? ` in warehouses matching "${p.warehouse}"` : '';
  if (!levels.length) return `No reorder levels are set${scope}.`;
  if (!low.length) return `No item is below its reorder level${scope} (${levels.length} item/warehouse lines checked).`;
  return [
    `${low.length} item/warehouse line(s) below reorder level${scope} (available = on hand - reserved for open orders):`,
    ...low.map((l) => `- ${l.parent} @ ${l.warehouse}: available ${qty(l.available)} (on hand ${qty(l.onHand)}, reserved ${qty(l.reserved)}) < reorder level ${qty(l.warehouse_reorder_level)}; reorder qty ${qty(l.warehouse_reorder_qty)}`),
  ].join('\n');
}

// ---------------------------------------------------------------------------
interface InvoiceRow { name: string; customer: string; posting_date: string; due_date: string; grand_total: number; outstanding_amount: number; status: string; currency: string }
interface CustomerDoc { name: string; customer_name: string; customer_group: string; payment_terms?: string; credit_limits?: { credit_limit: number }[] }

const INVOICE_FIELDS = ['name', 'customer', 'posting_date', 'due_date', 'grand_total', 'outstanding_amount', 'status', 'currency'];

export async function listInvoices(
  erp: ErpClient,
  p: { customer?: string; unpaidOnly: boolean; limit: number },
): Promise<string> {
  const filters: Filter[] = [['docstatus', '=', 1]];
  if (p.customer) filters.push(['customer', '=', (await resolveCustomer(erp, p.customer)).name]);
  if (p.unpaidOnly) filters.push(['outstanding_amount', '>', 0]);
  const rows = await erp.list<InvoiceRow>('Sales Invoice', { fields: INVOICE_FIELDS, filters, orderBy: 'posting_date desc', limit: p.limit });
  if (!rows.length) return 'No invoices match, among the invoices you can see in ERPNext.';
  const outstanding = rows.reduce((s, r) => s + r.outstanding_amount, 0);
  // Counts per status are computed here so the model does not have to count (it miscounts long lists).
  const byStatus = new Map<string, { n: number; total: number; outstanding: number }>();
  for (const r of rows) {
    const s = byStatus.get(r.status) ?? { n: 0, total: 0, outstanding: 0 };
    s.n += 1; s.total += r.grand_total; s.outstanding += r.outstanding_amount;
    byStatus.set(r.status, s);
  }
  return [
    `${rows.length} invoice(s)${rows.length === p.limit ? ` (first ${p.limit})` : ''}; outstanding on these: ${money(outstanding)} ${rows[0].currency}`,
    `By status (exact counts, use these): ${[...byStatus].map(([st, s]) => `${st} ${s.n} (total ${money(s.total)}, outstanding ${money(s.outstanding)})`).join('; ')}`,
    ...rows.map((r) => `- ${r.name} | ${r.customer} | posted ${r.posting_date} | due ${r.due_date} | ${r.status} | total ${money(r.grand_total)} | outstanding ${money(r.outstanding_amount)}`),
  ].join('\n');
}

/**
 * Balance and credit exposure for one customer, as of a date:
 * unpaid invoices (with overdue part) + open orders not yet invoiced (incl. VAT) vs the credit limit.
 */
export async function customerBalance(erp: ErpClient, p: { customer: string; asOf: string }): Promise<string> {
  const c = await resolveCustomer(erp, p.customer);
  const doc = await erp.get<CustomerDoc>('Customer', c.name);
  const limit = doc.credit_limits?.[0]?.credit_limit ?? 0;

  const lines = [`Customer: ${doc.customer_name} (group ${doc.customer_group}${doc.payment_terms ? `, terms ${doc.payment_terms}` : ''})`];
  let exposure = 0;
  let partial = false;

  try {
    const inv = await erp.list<InvoiceRow>('Sales Invoice', {
      fields: INVOICE_FIELDS, filters: [['customer', '=', c.name], ['docstatus', '=', 1], ['outstanding_amount', '>', 0]],
      orderBy: 'due_date asc', limit: 0,
    });
    const unpaid = inv.reduce((s, r) => s + r.outstanding_amount, 0);
    const overdue = inv.filter((r) => r.due_date < p.asOf);
    exposure += unpaid;
    lines.push(`Unpaid invoices: ${money(unpaid)} EGP in ${inv.length} invoice(s); overdue as of ${p.asOf}: ${money(overdue.reduce((s, r) => s + r.outstanding_amount, 0))} EGP`);
    for (const r of overdue) {
      const days = Math.round((Date.parse(p.asOf) - Date.parse(r.due_date)) / 86_400_000);
      lines.push(`  - ${r.name} due ${r.due_date} (${days} days overdue): ${money(r.outstanding_amount)}`);
    }
  } catch (err) {
    if (!(err instanceof ErpError && err.kind === 'forbidden')) throw err;
    partial = true;
    lines.push('Unpaid invoices: not shown, ERPNext says you do not have permission to read Sales Invoices.');
  }

  const orders = await erp.list<SalesOrderRow>('Sales Order', {
    fields: ['name', 'grand_total', 'per_billed', 'status'],
    filters: [['customer', '=', c.name], ['docstatus', '=', 1], ['status', 'in', ['To Deliver and Bill', 'To Bill', 'To Deliver']]], limit: 0,
  });
  const unbilled = orders.reduce((s, o) => s + o.grand_total * (1 - o.per_billed / 100), 0);
  exposure += unbilled;
  lines.push(`Open orders not yet invoiced: ${money(unbilled)} EGP incl. VAT (${orders.map((o) => `${o.name} ${o.status}`).join(', ') || 'none'})`);
  lines.push(limit
    ? `Credit limit: ${money(limit)} EGP. Exposure: ${money(exposure)} EGP (${Math.round((exposure / limit) * 100)}% of limit)${exposure > limit ? ' - OVER the credit limit' : ''}.`
    : `No credit limit set. Exposure: ${money(exposure)} EGP.`);
  if (partial) lines.push('Exposure is incomplete: it leaves out unpaid invoices you cannot see.');
  return lines.join('\n');
}
