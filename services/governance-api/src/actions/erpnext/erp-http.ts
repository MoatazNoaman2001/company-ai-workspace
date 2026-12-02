import { HttpError } from '../../core/errors.js';
import type { FetchFn } from '../../core/tokens.js';

/** Turns an ERPNext error body into one short line safe to show the requester (their own data, no internals). */
function erpMessage(body: unknown): string | null {
  const b = body as { _server_messages?: string; exception?: string } | null;
  try {
    if (b?._server_messages) {
      const msgs = (JSON.parse(b._server_messages) as string[]).map((m) => (JSON.parse(m) as { message?: string }).message ?? '');
      const text = msgs.join(' ').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
      if (text) return text.slice(0, 300);
    }
  } catch {
    // fall through
  }
  const exc = b?.exception?.split(':').slice(1).join(':').trim();
  return exc ? exc.slice(0, 300) : null;
}

/** ERPNext REST as the requester (Bearer token from the vault). */
export class ErpHttp {
  constructor(private readonly baseUrl: string, private readonly token: string, private readonly fetchFn: FetchFn) {}

  async get<T>(path: string, query?: Record<string, unknown>): Promise<T> {
    const q = query ? `?${new URLSearchParams(Object.entries(query).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]))}` : '';
    return this.send<T>('GET', `${path}${q}`);
  }

  post<T>(path: string, body: unknown): Promise<T> {
    return this.send<T>('POST', path, body);
  }

  private async send<T>(method: string, path: string, body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await this.fetchFn(`${this.baseUrl.replace(/\/$/, '')}${path}`, {
        method,
        headers: { authorization: `Bearer ${this.token}`, accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new HttpError(502, 'provider_unavailable', 'ERPNext is not reachable right now. Try again later.');
    }
    const json = (await res.json().catch(() => null)) as { data?: unknown; message?: unknown } | null;
    if (res.ok) return (json?.data ?? json?.message) as T;
    if (res.status === 401) {
      throw new HttpError(409, 'not_connected', 'ERPNext did not accept your stored connection. Connect ERPNext again in My connections.');
    }
    if (res.status === 403) {
      throw new HttpError(403, 'erp_forbidden', `ERPNext says you do not have permission for this.${erpMessage(json) ? ` (${erpMessage(json)})` : ''}`);
    }
    if (res.status === 404) throw new HttpError(404, 'erp_not_found', 'ERPNext could not find a record this action needs.');
    if (res.status === 400 || res.status === 409 || res.status === 417) {
      throw new HttpError(422, 'erp_rejected', `ERPNext rejected it: ${erpMessage(json) ?? 'validation error'}.`);
    }
    throw new HttpError(502, 'provider_unavailable', `ERPNext answered ${res.status}.`);
  }
}
