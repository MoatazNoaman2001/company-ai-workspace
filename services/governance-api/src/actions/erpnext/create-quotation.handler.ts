import { z } from 'zod';
import type { Config } from '../../core/config.js';
import type { ActionHandler, ApprovalRow, RiskAssessment, RiskContext } from '../../core/handlers.js';
import type { FetchFn } from '../../core/tokens.js';
import type { VaultService } from '../../vault/vault.service.js';
import { ErpHttp } from './erp-http.js';
import { allowedDiscount, FINANCE_APPROVAL_NET, pricingVersion, totals, VAT_RATE } from './pricing.js';

const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const quotationPayload = z.object({
  /** ERPNext Customer name (id), resolved by mcp-erpnext as the user. */
  customer: z.string().min(1).max(140),
  customerName: z.string().min(1).max(140),
  company: z.string().min(1).max(140),
  /** Customer group as read from ERPNext (Gold/Silver/Bronze). */
  tier: z.string().max(140).nullable(),
  validTill: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  lines: z.array(z.object({
    itemCode: z.string().min(1).max(140),
    itemName: z.string().max(140),
    qty: z.number().positive().max(100_000),
    /** From the selling price list, read by mcp-erpnext; re-checked against ERPNext at confirm time. */
    listPrice: z.number().nonnegative(),
    discountPercent: z.number().min(0).max(100),
  })).min(1).max(50),
});
export type QuotationPayload = z.infer<typeof quotationPayload>;

interface QuotationDoc { name: string; net_total: number; grand_total: number; status: string; docstatus: number }

/**
 * erpnext/create_quotation: creates a DRAFT quotation in ERPNext as the requester, after they confirm.
 * Risk (SAL-POL-002): a discount above the policy allowance needs the Sales Director, net above the
 * self-confirm limit a department approver, above 250,000 EGP Finance too. ERPNext's own permissions apply
 * on execute, because it runs with the requester's own token from the vault.
 */
export class CreateQuotationHandler implements ActionHandler {
  readonly connector = 'erpnext';
  readonly action = 'create_quotation';
  readonly payloadSchema = quotationPayload;

  constructor(
    private readonly cfg: Pick<Config, 'ERP_URL' | 'ERP_PUBLIC_URL' | 'ERP_VAT_ACCOUNT' | 'ERP_PRICE_LIST'>,
    private readonly vault: Pick<VaultService, 'getAccessToken'>,
    private readonly fetchFn: FetchFn,
  ) {}

  async assessRisk(payload: unknown, ctx: RiskContext): Promise<RiskAssessment> {
    const p = payload as QuotationPayload;
    const over = p.lines.filter((l) => l.discountPercent > allowedDiscount(l.qty, p.tier) + 1e-9);
    const { net } = totals(p.lines);
    if (net > FINANCE_APPROVAL_NET) {
      return { level: 'high', reason: `Net ${money(net)} EGP is above ${money(FINANCE_APPROVAL_NET)} EGP, so the department approver and the Finance Manager must approve (pricing policy rule 7).` };
    }
    if (over.length) {
      const l = over[0];
      return { level: 'medium', reason: `${l.itemCode}: ${l.discountPercent}% discount is above the ${allowedDiscount(l.qty, p.tier)}% allowed for ${l.qty} units and tier ${p.tier ?? 'none'}, so the Sales Director must approve it (pricing policy rules 2-5).` };
    }
    if (net > ctx.selfConfirmLimit) {
      return { level: 'medium', reason: `Net ${money(net)} EGP is above ${money(ctx.selfConfirmLimit)} EGP, so a department approver must approve it (pricing policy rule 7).` };
    }
    return { level: 'low' };
  }

  versionFromPayload(payload: unknown): string {
    const p = payload as QuotationPayload;
    return pricingVersion(p.tier, p.lines);
  }

  preview(payload: unknown): Record<string, unknown> {
    const p = payload as QuotationPayload;
    const lines = p.lines.map((l) => {
      const rate = Math.round(l.listPrice * (1 - l.discountPercent / 100) * 100) / 100;
      return { itemCode: l.itemCode, itemName: l.itemName, qty: l.qty, listPrice: l.listPrice, discountPercent: l.discountPercent,
        policyMaxDiscount: allowedDiscount(l.qty, p.tier), rate, net: Math.round(l.qty * rate * 100) / 100 };
    });
    const listTotal = Math.round(p.lines.reduce((s, l) => s + l.qty * l.listPrice, 0) * 100) / 100;
    const t = totals(p.lines);
    return {
      kind: 'quotation', customer: p.customerName, tier: p.tier, validTill: p.validTill, currency: 'EGP', vatRate: VAT_RATE, lines,
      listTotal, discountTotal: Math.round((listTotal - t.net) * 100) / 100, ...t,
    };
  }

  async ready(row: ApprovalRow): Promise<void> {
    await this.vault.getAccessToken(row.requester_email, 'erpnext');
  }

  /** The customer's tier and the list prices now, read as the requester. */
  async currentVersion(row: ApprovalRow): Promise<string> {
    const p = row.payload as QuotationPayload;
    const erp = await this.erp(row);
    const customer = await erp.get<{ customer_group: string | null }>(`/api/resource/Customer/${encodeURIComponent(p.customer)}`);
    const codes = [...new Set(p.lines.map((l) => l.itemCode))];
    // Sales users cannot read Item Price directly; ERPNext's own pricing method is what its quotation form uses.
    const prices = await Promise.all(codes.map(async (code) => {
      const d = await erp.post<{ price_list_rate?: number }>('/api/method/erpnext.stock.get_item_details.get_item_details', {
        ctx: {
          item_code: code, customer: p.customer, company: p.company, doctype: 'Quotation', selling_price_list: this.cfg.ERP_PRICE_LIST,
          currency: 'EGP', price_list_currency: 'EGP', conversion_rate: 1, plc_conversion_rate: 1, qty: 1, ignore_pricing_rule: 1,
        },
      });
      // A missing price reads as -1, so it never matches.
      return { itemCode: code, listPrice: d?.price_list_rate || -1 };
    }));
    return pricingVersion(customer.customer_group, prices);
  }

  async execute(row: ApprovalRow): Promise<Record<string, unknown>> {
    const p = row.payload as QuotationPayload;
    const erp = await this.erp(row);
    const doc = await erp.post<QuotationDoc>('/api/resource/Quotation', {
      quotation_to: 'Customer',
      party_name: p.customer,
      company: p.company,
      transaction_date: row.decided_at ? new Date(row.decided_at).toISOString().slice(0, 10) : undefined,
      valid_till: p.validTill,
      selling_price_list: this.cfg.ERP_PRICE_LIST,
      disable_rounded_total: 1,
      items: p.lines.map((l) => ({
        item_code: l.itemCode, qty: l.qty, price_list_rate: l.listPrice, discount_percentage: l.discountPercent,
        rate: Math.round(l.listPrice * (1 - l.discountPercent / 100) * 100) / 100,
      })),
      taxes: [{ charge_type: 'On Net Total', account_head: this.cfg.ERP_VAT_ACCOUNT, rate: VAT_RATE, description: `VAT ${VAT_RATE}%` }],
    });
    const expected = totals(p.lines);
    return {
      quotation: doc.name,
      status: doc.status ?? 'Draft',
      netTotal: doc.net_total,
      grandTotal: doc.grand_total,
      matchesConfirmed: Math.abs(doc.grand_total - expected.total) < 0.05,
      link: this.cfg.ERP_PUBLIC_URL ? `${this.cfg.ERP_PUBLIC_URL.replace(/\/$/, '')}/app/quotation/${encodeURIComponent(doc.name)}` : undefined,
    };
  }

  private async erp(row: ApprovalRow): Promise<ErpHttp> {
    const { accessToken } = await this.vault.getAccessToken(row.requester_email, 'erpnext');
    return new ErpHttp(this.cfg.ERP_URL, accessToken, this.fetchFn);
  }
}
