import { ErpError, likeContains, type ErpClient } from './erp.client.js';
import { resolveCustomer } from './erp.queries.js';
import { allowedDiscount, totals, VAT_RATE } from './pricing.js';

export const PRICE_LIST = 'Standard Selling';

const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export interface QuoteInput {
  customer: string;
  items: { item: string; qty: number; discountPercent?: number }[];
  validDays: number;
}

interface ItemRow { item_code: string; item_name: string }

/** Free text (code or name) to exactly one item the user can see. */
async function resolveItem(erp: ErpClient, text: string): Promise<ItemRow> {
  const byCode = await erp.list<ItemRow>('Item', { fields: ['item_code', 'item_name'], filters: [['item_code', '=', text]], limit: 1 });
  if (byCode[0]) return byCode[0];
  const rows = await erp.list<ItemRow>('Item', {
    fields: ['item_code', 'item_name'], filters: [['item_name', 'like', likeContains(text)], ['disabled', '=', 0]], limit: 10,
  });
  const exact = rows.find((r) => r.item_name.toLowerCase() === text.toLowerCase());
  if (exact) return exact;
  if (rows.length === 1) return rows[0];
  if (!rows.length) throw new ErpError('not_found', `No item matching "${text}" that you can see in ERPNext.`);
  throw new ErpError('invalid', `"${text}" matches several items: ${rows.map((r) => `${r.item_code} (${r.item_name})`).join('; ')}. Say which one.`);
}

/**
 * Reads everything as the user (customer, tier, items, list prices) and builds the approval payload.
 * Discounts default to the policy allowance (volume + tier, max 12%). Nothing is written.
 */
export async function prepareQuotation(erp: ErpClient, input: QuoteInput, today: Date) {
  const c = await resolveCustomer(erp, input.customer);
  const customer = await erp.get<{ name: string; customer_name: string; customer_group: string | null }>('Customer', c.name);
  const companies = await erp.list<{ name: string }>('Company', { fields: ['name'], limit: 2 });
  if (companies.length !== 1) throw new ErpError('invalid', 'Cannot tell which ERPNext company to quote from.');
  const company = companies[0].name;
  const items = await Promise.all(input.items.map((i) => resolveItem(erp, i.item)));
  const prices = await Promise.all(items.map((it, i) =>
    erp.itemPrice({ itemCode: it.item_code, customer: customer.name, company, priceList: PRICE_LIST, qty: input.items[i].qty })));
  const tier = customer.customer_group;

  const lines = input.items.map((req, i) => {
    const it = items[i];
    const listPrice = prices[i].priceListRate;
    if (!listPrice) throw new ErpError('not_found', `${it.item_code} has no price in the ${PRICE_LIST} price list.`);
    const allowed = allowedDiscount(req.qty, tier);
    return { itemCode: it.item_code, itemName: it.item_name, qty: req.qty, listPrice, discountPercent: req.discountPercent ?? allowed, allowed };
  });
  const t = totals(lines);
  const validTill = new Date(today.getTime() + input.validDays * 86_400_000).toISOString().slice(0, 10);

  const payload = {
    customer: customer.name, customerName: customer.customer_name, company, tier, validTill,
    lines: lines.map(({ allowed: _a, ...l }) => l),
  };
  const preview = [
    `Quotation for ${customer.customer_name} (tier ${tier ?? 'none'}), valid till ${validTill}:`,
    ...lines.map((l) => `- ${l.itemCode} ${l.itemName} | qty ${l.qty} | list ${money(l.listPrice)} | discount ${l.discountPercent}% (policy allows ${l.allowed}%) | net ${money(Math.round(l.qty * Math.round(l.listPrice * (1 - l.discountPercent / 100) * 100)) / 100)}`),
    `Net ${money(t.net)} + VAT ${VAT_RATE}% ${money(t.vat)} = ${money(t.total)} EGP`,
  ];
  return { payload, totals: t, preview, summary: `Draft quotation for ${customer.customer_name}: ${lines.length} line(s), ${money(t.total)} EGP incl. VAT` };
}
