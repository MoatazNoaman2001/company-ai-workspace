import { createHash } from 'node:crypto';
import { expect, vi } from 'vitest';

/** A fake ERPNext OAuth server: issues numbered tokens, checks PKCE, records revocations. */
export class FakeErp {
  n = 0;
  owner = new Map<string, string>(); // access token -> ERPNext user
  refresh = new Map<string, string>(); // refresh token -> ERPNext user
  challenges = new Map<string, string>(); // code -> code_challenge
  revoked: string[] = [];
  refreshCalls = 0;
  failRefresh = false;
  user = 'alice@example.com';
  /** ERPNext data the REST fakes serve. */
  tiers: Record<string, string> = { 'Nile Co': 'Gold' };
  prices: Record<string, number> = { 'CP-50': 10_000, 'SP-9': 250 };
  /** Customers each ERPNext user may use (User Permission); missing user = all. */
  allowed: Record<string, string[]> = {};
  quotations: { by: string; body: Record<string, unknown> }[] = [];

  /** What the user's browser does after Allow: ERPNext issues a code for the challenge in the authorize URL. */
  approve(authorizeUrl: string) {
    const u = new URL(authorizeUrl);
    const code = `code-${++this.n}`;
    this.challenges.set(code, u.searchParams.get('code_challenge')!);
    return { code, state: u.searchParams.get('state')! };
  }

  private issue(user: string) {
    const at = `AT-${++this.n}-secret`;
    const rt = `RT-${this.n}-secret`;
    this.owner.set(at, user);
    this.refresh.set(rt, user);
    return { access_token: at, refresh_token: rt, expires_in: 3600, scope: 'all openid', token_type: 'Bearer' };
  }

  fetch = vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    const form = new URLSearchParams(String(init?.body ?? ''));
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    if (url.pathname.endsWith('.get_token')) {
      expect(form.get('client_id')).toBe('gov-client');
      expect(form.get('client_secret')).toBe('gov-secret');
      if (form.get('grant_type') === 'authorization_code') {
        const challenge = this.challenges.get(form.get('code')!);
        const verifier = form.get('code_verifier') ?? '';
        if (!challenge || createHash('sha256').update(verifier).digest('base64url') !== challenge) return json({ error: 'invalid_grant' }, 400);
        this.challenges.delete(form.get('code')!);
        return json(this.issue(this.user));
      }
      this.refreshCalls += 1;
      const user = this.refresh.get(form.get('refresh_token')!);
      if (this.failRefresh || !user) return json({ error: 'invalid_grant' }, 400);
      return json(this.issue(user));
    }
    if (url.pathname.endsWith('.revoke_token')) {
      this.revoked.push(`${form.get('token_type_hint')}:${form.get('token')}`);
      return json({});
    }
    if (url.pathname.endsWith('frappe.auth.get_logged_user')) {
      const user = this.owner.get(String(new Headers(init?.headers).get('authorization')).replace('Bearer ', ''));
      return user ? json({ message: user }) : json({}, 401);
    }
    const bearer = this.owner.get(String(new Headers(init?.headers).get('authorization')).replace('Bearer ', ''));
    if (url.pathname.startsWith('/api/resource/')) {
      if (!bearer) return json({}, 401);
      const [, , , doctype, name] = url.pathname.split('/').map(decodeURIComponent);
      if (doctype === 'Customer' && name) return this.tiers[name] ? json({ data: { name, customer_group: this.tiers[name] } }) : json({}, 404);
      if (doctype === 'Item Price') {
        const codes = (JSON.parse(url.searchParams.get('filters')!) as [string, string, unknown][]).find((f) => f[0] === 'item_code')![2] as string[];
        return json({ data: codes.filter((c) => c in this.prices).map((c) => ({ item_code: c, price_list_rate: this.prices[c] })) });
      }
      if (doctype === 'Quotation' && init?.method === 'POST') {
        const body = JSON.parse(String(init.body)) as { party_name: string; items: { qty: number; rate: number }[] };
        const ok = this.allowed[bearer];
        if (ok && !ok.includes(body.party_name)) {
          return json({ exc_type: 'PermissionError', _server_messages: JSON.stringify([JSON.stringify({ message: `Not permitted for Customer <b>${body.party_name}</b>` })]) }, 403);
        }
        this.quotations.push({ by: bearer, body });
        const net = body.items.reduce((s, i) => s + i.qty * i.rate, 0);
        return json({ data: { name: `SAL-QTN-2026-0000${this.quotations.length}`, status: 'Draft', docstatus: 0, net_total: net, grand_total: Math.round(net * 114) / 100 } });
      }
    }
    return json({}, 404);
  });
}

