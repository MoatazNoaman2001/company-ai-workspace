export type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

export type ErpErrorKind = 'unauthorized' | 'forbidden' | 'not_found' | 'invalid' | 'upstream';

/** Error whose message is safe to show to the user and the model. */
export class ErpError extends Error {
  constructor(
    readonly kind: ErpErrorKind,
    message: string,
  ) {
    super(message);
  }
}

/** Frappe list filter: [field, operator, value]. */
export type Filter = [string, string, unknown];

export interface ListOptions {
  fields: string[];
  filters?: Filter[];
  orderBy?: string;
  /** 0 = all rows. */
  limit?: number;
  /** Required by Frappe when listing a child table (e.g. "Item" for "Item Reorder"). */
  parent?: string;
}

/** Builds a Frappe REST list URL. Exported for tests. */
export function buildListUrl(base: string, doctype: string, opts: ListOptions): string {
  const q = new URLSearchParams({ fields: JSON.stringify(opts.fields), limit_page_length: String(opts.limit ?? 20) });
  if (opts.filters?.length) q.set('filters', JSON.stringify(opts.filters));
  if (opts.orderBy) q.set('order_by', opts.orderBy);
  if (opts.parent) q.set('parent', opts.parent);
  return `${base}/api/resource/${encodeURIComponent(doctype)}?${q}`;
}

/** Escapes % and _ so user text is matched literally inside a LIKE filter. */
export function likeContains(text: string): string {
  return `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

/**
 * ERPNext REST client bound to ONE user's OAuth access token. Every request runs as that user,
 * so ERPNext's own roles and User Permissions decide what comes back (FR-09). Read-only: the only POST is
 * itemPrice(), ERPNext's read-only pricing method (the same call its quotation form makes).
 */
export class ErpClient {
  private readonly base: string;

  constructor(
    private readonly accessToken: string,
    baseUrl: string,
    private readonly fetchFn: FetchFn,
  ) {
    this.base = baseUrl.replace(/\/$/, '');
  }

  /** The ERPNext user (email) behind the token. */
  async whoami(): Promise<string> {
    const body = await this.request<{ message: string }>(`${this.base}/api/method/frappe.auth.get_logged_user`, 'your account');
    return String(body.message ?? '').toLowerCase();
  }

  async list<T>(doctype: string, opts: ListOptions): Promise<T[]> {
    const body = await this.request<{ data: T[] }>(buildListUrl(this.base, doctype, opts), doctype);
    return body.data ?? [];
  }

  async get<T>(doctype: string, name: string): Promise<T> {
    const url = `${this.base}/api/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}`;
    const body = await this.request<{ data: T }>(url, doctype);
    return body.data;
  }

  /**
   * Price list rate for one item, as ERPNext's quotation form computes it for this user. Sales users may not read
   * the Item Price list directly (only Sales Master Manager can); this is how ERPNext itself prices for them.
   */
  async itemPrice(ctx: { itemCode: string; customer: string; company: string; priceList: string; qty: number }): Promise<{ priceListRate: number; itemName: string }> {
    const body = await this.request<{ message: { price_list_rate?: number; item_name?: string } }>(
      `${this.base}/api/method/erpnext.stock.get_item_details.get_item_details`, `prices for ${ctx.itemCode}`,
      { ctx: {
        item_code: ctx.itemCode, customer: ctx.customer, company: ctx.company, doctype: 'Quotation', selling_price_list: ctx.priceList,
        currency: 'EGP', price_list_currency: 'EGP', conversion_rate: 1, plc_conversion_rate: 1, qty: ctx.qty, ignore_pricing_rule: 1,
      } },
    );
    return { priceListRate: Number(body.message?.price_list_rate ?? 0), itemName: String(body.message?.item_name ?? '') };
  }

  private async request<T>(url: string, what: string, postBody?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await this.fetchFn(url, {
        method: postBody ? 'POST' : 'GET',
        headers: { Authorization: `Bearer ${this.accessToken}`, Accept: 'application/json', ...(postBody ? { 'Content-Type': 'application/json' } : {}) },
        body: postBody ? JSON.stringify(postBody) : undefined,
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new ErpError('upstream', 'ERPNext is not reachable right now. Try again in a minute.');
    }
    if (res.ok) return (await res.json()) as T;
    switch (res.status) {
      case 401:
        throw new ErpError('unauthorized', 'Your ERPNext connection has expired. Reconnect ERPNext from the MCP menu and try again.');
      case 403:
        throw new ErpError('forbidden', `ERPNext says you do not have permission to read ${what}.`);
      case 404:
        throw new ErpError('not_found', `Not found in ERPNext, or you do not have access to it.`);
      case 417:
      case 400:
        throw new ErpError('invalid', 'ERPNext rejected the query.');
      default:
        throw new ErpError('upstream', `ERPNext returned an error (${res.status}).`);
    }
  }
}
