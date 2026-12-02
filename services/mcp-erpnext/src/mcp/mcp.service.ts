import { Inject, Injectable } from '@nestjs/common';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import type { CallerContext } from '../common/caller/caller.guard.js';
import { APP_CONFIG, type Config } from '../config/config.module.js';
import { ErpError, type ErpClient } from '../erp/erp.client.js';
import { ErpService } from '../erp/erp.module.js';
import { prepareQuotation } from '../erp/quotation.js';
import { GovernanceService } from '../governance/governance.service.js';
import {
  customerBalance, getSalesOrder, listInvoices, listSalesOrders, lowStock, SALES_ORDER_STATUSES,
} from '../erp/erp.queries.js';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const text = (t: string) => ({ content: [{ type: 'text' as const, text: t }] });
const READ_ONLY = { readOnlyHint: true, openWorldHint: false } as const;

/**
 * Builds one MCP server per request (stateless), with ERPNext tools bound to the caller's token.
 * Read tools answer directly; the write tool only queues a request in governance-api (BRD rule 6).
 */
@Injectable()
export class McpService {
  constructor(
    @Inject(ErpService) private readonly erpService: ErpService,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(APP_CONFIG) private readonly cfg: Config,
    @Inject(GovernanceService) private readonly governance: GovernanceService,
  ) {}

  buildServer(caller: CallerContext): McpServer {
    const server = new McpServer({ name: 'erpnext', version: '0.1.0' });
    const erp = this.erpService.forUser(caller.accessToken);
    const requireMatch = this.cfg.ERP_REQUIRE_MATCHING_EMAIL;
    const audit = this.audit;

    /** Checks who the token belongs to, runs the query as that user, and audits the call. */
    const run = <A>(tool: string, summarize: (a: A) => Record<string, unknown>, fn: (erp: ErpClient, a: A) => Promise<string>) =>
      async (args: A) => {
        const started = Date.now();
        let erpUser = '';
        try {
          erpUser = await erp.whoami();
          if (requireMatch && erpUser !== caller.userEmail) {
            throw new ErpError('forbidden',
              `ERPNext is connected as ${erpUser}, which is not your account (${caller.userEmail}). Disconnect ERPNext from the MCP menu and connect again with your own ERPNext account.`);
          }
          const out = await fn(erp, args);
          audit.toolCall(caller, tool, { ...summarize(args), erpUser }, started, 'ok');
          return text(out);
        } catch (err) {
          const known = err instanceof ErpError;
          audit.toolCall(caller, tool, { ...summarize(args), erpUser: erpUser || undefined }, started, known ? err.kind : 'error');
          return { isError: true, ...text(known ? err.message : 'Unexpected error while calling ERPNext.') };
        }
      };

    server.registerTool(
      'erp_list_sales_orders',
      {
        title: 'List sales orders',
        description:
          'Lists ERPNext sales orders the user can see, newest first, with status, total (incl. VAT) and delivered/billed %. ' +
          'Statuses: Draft (not submitted), To Deliver and Bill, To Bill (delivered, not invoiced), Completed (delivered and invoiced), Cancelled.',
        inputSchema: {
          status: z.enum(SALES_ORDER_STATUSES).optional().describe('Only orders with this status'),
          customer: z.string().min(2).max(140).optional().describe('Customer name or part of it'),
          fromDate: isoDate.optional().describe('Order date from (YYYY-MM-DD)'),
          toDate: isoDate.optional().describe('Order date to (YYYY-MM-DD)'),
          limit: z.number().int().min(1).max(100).default(30).describe('Maximum orders (1-100)'),
        },
        annotations: READ_ONLY,
      },
      run('erp_list_sales_orders', (a) => ({ status: a.status, customer: Boolean(a.customer), fromDate: a.fromDate, toDate: a.toDate }), listSalesOrders),
    );

    server.registerTool(
      'erp_get_sales_order',
      {
        title: 'Get one sales order',
        description: 'Reads one ERPNext sales order with its lines (item, qty, list price, discount %, rate, amount, delivered qty).',
        inputSchema: { name: z.string().min(3).max(140).describe('Sales order id, e.g. SO-5004') },
        annotations: READ_ONLY,
      },
      run('erp_get_sales_order', (a) => ({ name: a.name }), (e, a) => getSalesOrder(e, a.name)),
    );

    server.registerTool(
      'erp_low_stock',
      {
        title: 'Items below reorder level',
        description:
          'Lists item/warehouse lines where available stock (on hand minus stock reserved for open sales orders) is below the reorder level set in ERPNext. Warehouses: Cairo, Alexandria.',
        inputSchema: { warehouse: z.string().min(2).max(140).optional().describe('Warehouse name or part of it, e.g. Cairo') },
        annotations: READ_ONLY,
      },
      run('erp_low_stock', (a) => ({ warehouse: a.warehouse }), lowStock),
    );

    server.registerTool(
      'erp_customer_balance',
      {
        title: 'Customer balance and credit exposure',
        description:
          'For one customer: unpaid invoices (and the overdue part), open orders not yet invoiced, credit limit and total exposure. Use for credit checks before new orders.',
        inputSchema: {
          customer: z.string().min(2).max(140).describe('Customer name or part of it'),
          asOf: isoDate.optional().describe('Date for the overdue calculation (default today)'),
        },
        annotations: READ_ONLY,
      },
      run('erp_customer_balance', (a) => ({ customer: true, asOf: a.asOf }),
        (e, a) => customerBalance(e, { customer: a.customer, asOf: a.asOf ?? new Date().toISOString().slice(0, 10) })),
    );

    server.registerTool(
      'erp_list_invoices',
      {
        title: 'List sales invoices',
        description: 'Lists submitted ERPNext sales invoices the user can see, newest first, with due date and outstanding amount.',
        inputSchema: {
          customer: z.string().min(2).max(140).optional().describe('Customer name or part of it'),
          unpaidOnly: z.boolean().default(false).describe('Only invoices with an outstanding amount'),
          limit: z.number().int().min(1).max(100).default(30).describe('Maximum invoices (1-100)'),
        },
        annotations: READ_ONLY,
      },
      run('erp_list_invoices', (a) => ({ customer: Boolean(a.customer), unpaidOnly: a.unpaidOnly }), listInvoices),
    );

    const governance = this.governance;
    server.registerTool(
      'erp_create_quotation',
      {
        title: 'Prepare a quotation (needs your confirmation)',
        description:
          'Prepares a sales quotation for a customer and puts it in the user’s pending actions. NOTHING is created in ERPNext ' +
          'until the user confirms it on the governance dashboard; then it is created as a Draft quotation under their own ERPNext account. ' +
          'Prices come from the ERPNext price list. If no discount is given, each line gets the discount the pricing policy allows ' +
          '(volume + customer tier, max 12%). Larger discounts, or net above the self-confirm limit, are refused with the policy reason. ' +
          'Always show the user the lines, totals and the confirm link from the result.',
        inputSchema: {
          customer: z.string().min(2).max(140).describe('Customer name (or part of it)'),
          items: z.array(z.object({
            item: z.string().min(1).max(140).describe('Item code (e.g. CP-50) or item name'),
            qty: z.number().positive().max(100000).describe('Quantity'),
            discountPercent: z.number().min(0).max(100).optional().describe('Line discount %; omit to apply the policy allowance'),
          })).min(1).max(20).describe('Quotation lines'),
          validDays: z.number().int().min(1).max(90).default(30).describe('Days the quotation is valid'),
        },
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
      },
      run('erp_create_quotation', (a) => ({ customer: Boolean(a.customer), lines: a.items.length }), async (erpc, a) => {
        const q = await prepareQuotation(erpc, a, new Date());
        const pending = await governance.requestApproval(caller.userEmail, {
          connector: 'erpnext', action: 'create_quotation', target: { system: 'erpnext', type: 'Quotation' },
          summary: q.summary, payload: q.payload, after: { ...q.totals, lines: q.payload.lines, validTill: q.payload.validTill },
        });
        return [
          'NOT created yet: this quotation is waiting for your confirmation.',
          ...q.preview,
          `Confirm or reject it here: ${pending.confirmUrl ?? '(dashboard: My pending actions)'} (expires ${pending.expiresAt}).`,
          'After you confirm, it is created in ERPNext as a Draft quotation under your account. You need ERPNext connected in My connections on the dashboard.',
        ].join('\n');
      }),
    );

    return server;
  }
}
