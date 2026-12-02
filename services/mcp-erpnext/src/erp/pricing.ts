/**
 * Delta Pumps pricing policy (SAL-POL-002) as code. Same rules as governance-api src/actions/erpnext/pricing.ts,
 * which recomputes everything itself and decides the risk; this copy only prepares the preview and default discounts.
 */
export const VAT_RATE = 14;
/** Rule 4: volume + tier discount, capped. */
export const MAX_POLICY_DISCOUNT = 12;
/** Rule 7: above this net amount Finance must approve as well. */
export const FINANCE_APPROVAL_NET = 250_000;

const TIER_DISCOUNT: Record<string, number> = { Gold: 7, Silver: 4, Bronze: 0 };

/** Rule 2: volume discount per line. */
export function volumeDiscount(qty: number): number {
  if (qty >= 100) return 8;
  if (qty >= 50) return 5;
  if (qty >= 20) return 3;
  return 0;
}

/** Rules 2-4: the discount a line may have without the Sales Director. Unknown tiers get no tier discount. */
export function allowedDiscount(qty: number, tier: string | null | undefined): number {
  return Math.min(MAX_POLICY_DISCOUNT, volumeDiscount(qty) + (TIER_DISCOUNT[tier ?? ''] ?? 0));
}

export interface QuoteLine {
  itemCode: string;
  qty: number;
  listPrice: number;
  discountPercent: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Rule 6: net = qty x price x (1 - discount); VAT on net. Rounded to piastres per line, like ERPNext. */
export function totals(lines: QuoteLine[]) {
  const net = round2(lines.reduce((s, l) => s + round2(l.qty * round2(l.listPrice * (1 - l.discountPercent / 100))), 0));
  const vat = round2((net * VAT_RATE) / 100);
  return { net, vat, total: round2(net + vat) };
}

/** What the request was priced on: the customer's tier and each item's list price. Changes make it stale. */
export function pricingVersion(tier: string | null | undefined, prices: { itemCode: string; listPrice: number }[]): string {
  const unique = new Map(prices.map((p) => [p.itemCode, p.listPrice.toFixed(2)]));
  return `tier=${tier ?? ''};${[...unique].sort(([a], [b]) => a.localeCompare(b)).map(([c, p]) => `${c}=${p}`).join(',')}`;
}
