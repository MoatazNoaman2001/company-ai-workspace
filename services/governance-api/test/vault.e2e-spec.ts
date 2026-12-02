import { createHash } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { loadConfig, type Config } from '../src/core/config.js';
import { migrate } from '../src/core/migrations.js';
import { APP_CONFIG, CLOCK, DB, HTTP_FETCH } from '../src/core/tokens.js';
import { VaultService } from '../src/vault/vault.service.js';
import { createTestDb } from './pglite.js';

const DASH = 'd'.repeat(40);
const ALICE = 'alice@example.com';
const BOB = 'bob@example.com';
const ADMIN = 'admin@example.com';

/** A fake ERPNext OAuth server: issues numbered tokens, checks PKCE, records revocations. */
class FakeErp {
  n = 0;
  owner = new Map<string, string>(); // access token -> ERPNext user
  refresh = new Map<string, string>(); // refresh token -> ERPNext user
  challenges = new Map<string, string>(); // code -> code_challenge
  revoked: string[] = [];
  refreshCalls = 0;
  failRefresh = false;
  user = ALICE;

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
    return json({}, 404);
  });
}

let erp: FakeErp;
let clock: Date;
let cfg: Config;
let db: Awaited<ReturnType<typeof createTestDb>>;
let app: INestApplication;
let base: string;
/** audit_events is append-only (cannot be cleared): tests look only at rows after this id. */
let auditFrom = 0;

beforeAll(async () => {
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  db = await createTestDb();
  await migrate(db);
  cfg = loadConfig({
    DATABASE_URL: 'unused', GOV_MCP_SECRET: 'm'.repeat(40), GOV_DASHBOARD_SECRET: DASH, ADMIN_EMAILS: ADMIN,
    DASHBOARD_URL: 'https://dash.example', SWEEP_INTERVAL_MS: '0', VAULT_KEYS: `1:${Buffer.alloc(32, 9).toString('base64')}`,
    ERP_URL: 'http://erpnext:8080', ERP_PUBLIC_URL: 'https://erp.example', GOV_ERP_CLIENT_ID: 'gov-client',
    GOV_ERP_CLIENT_SECRET: 'gov-secret', ERP_REQUIRE_MATCHING_EMAIL: 'true',
  });
  erp = new FakeErp();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(APP_CONFIG).useValue(cfg)
    .overrideProvider(DB).useValue(db)
    .overrideProvider(CLOCK).useValue(() => clock)
    .overrideProvider(HTTP_FETCH).useValue((i: string, init?: RequestInit) => erp.fetch(i, init))
    .compile();
  app = moduleRef.createNestApplication({ logger: false });
  await app.listen(0);
  base = (await app.getUrl()).replace('[::1]', '127.0.0.1');
});
afterAll(async () => {
  await app.close();
});
beforeEach(async () => {
  clock = new Date('2026-12-02T10:00:00Z');
  erp = new FakeErp(); // the HTTP_FETCH override reads `erp` on each call
  cfg.ERP_REQUIRE_MATCHING_EMAIL = true;
  cfg.GOV_ERP_CLIENT_ID = 'gov-client';
  await db.exec('DELETE FROM connector_credentials; DELETE FROM oauth_states;');
  auditFrom = Number((await db.query<{ m: string | null }>('SELECT max(id) AS m FROM audit_events')).rows[0].m ?? 0);
});

function call(method: string, path: string, opts: { actor?: string; body?: unknown; as?: 'mcp' | 'dashboard' } = {}) {
  const as = opts.as ?? 'dashboard';
  return fetch(base + path, {
    method,
    headers: {
      'content-type': 'application/json', 'x-service-name': as,
      'x-service-secret': as === 'mcp' ? 'm'.repeat(40) : DASH, 'x-actor-email': opts.actor ?? ALICE,
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
}

async function connect(actor = ALICE) {
  const start = await (await call('POST', '/v1/connections/erpnext/start', { actor })).json();
  const { code, state } = erp.approve(start.authorizeUrl);
  const res = await call('POST', '/v1/connections/erpnext/complete', { actor, body: { code, state } });
  return { start, code, state, res, body: await res.json() };
}

const vault = () => app.get(VaultService);
const outcomes = async () =>
  (await db.query<{ outcome: string }>(`SELECT outcome FROM audit_events WHERE kind = 'connection' AND id > $1 ORDER BY id`, [auditFrom])).rows.map((r) => r.outcome);

describe('connecting', () => {
  it('lists ERPNext as available and not connected', async () => {
    const body = await (await call('GET', '/v1/connections')).json();
    expect(body.items).toEqual([expect.objectContaining({ connector: 'erpnext', available: true, connected: false, account: null })]);
  });

  it('starts with PKCE S256 and the dashboard callback, then stores the account', async () => {
    const { start, res, body } = await connect();
    const u = new URL(start.authorizeUrl);
    expect(u.origin + u.pathname).toBe('https://erp.example/api/method/frappe.integrations.oauth2.authorize');
    expect(u.searchParams.get('code_challenge_method')).toBe('S256');
    expect(u.searchParams.get('redirect_uri')).toBe('https://dash.example/connections/erpnext/callback');
    expect(u.searchParams.get('client_id')).toBe('gov-client');
    expect(res.status).toBe(200);
    expect(body).toMatchObject({ connector: 'erpnext', connected: true, account: ALICE });
    expect(JSON.stringify(body)).not.toContain('secret');
  });

  it('a state works once, only for the user who started it, and only for 10 minutes', async () => {
    const start = await (await call('POST', '/v1/connections/erpnext/start')).json();
    const { code, state } = erp.approve(start.authorizeUrl);
    const asBob = await call('POST', '/v1/connections/erpnext/complete', { actor: BOB, body: { code, state } });
    expect((await asBob.json()).error.code).toBe('invalid_state');
    clock = new Date(clock.getTime() + 11 * 60_000);
    const late = await call('POST', '/v1/connections/erpnext/complete', { body: { code, state } });
    expect((await late.json()).error.code).toBe('invalid_state');

    clock = new Date('2026-12-02T10:00:00Z');
    const ok = await connect();
    expect(ok.res.status).toBe(200);
    const again = await call('POST', '/v1/connections/erpnext/complete', { body: { code: ok.code, state: ok.state } });
    expect((await again.json()).error.code).toBe('invalid_state');
  });

  it('identity rule: refuses (and revokes) an ERPNext account that is not the user', async () => {
    erp.user = 'rana@deltapv.example';
    const { res, body } = await connect();
    expect(res.status).toBe(403);
    expect(body.error.code).toBe('account_mismatch');
    expect(erp.revoked).toHaveLength(2);
    expect((await db.query('SELECT 1 FROM connector_credentials')).rows).toHaveLength(0);
    expect(await outcomes()).toContain('connect_refused');
  });

  it('demo mode (ERP_REQUIRE_MATCHING_EMAIL=false) stores the other account and shows it', async () => {
    cfg.ERP_REQUIRE_MATCHING_EMAIL = false;
    erp.user = 'rana@deltapv.example';
    const { body } = await connect();
    expect(body).toMatchObject({ connected: true, account: 'rana@deltapv.example' });
  });

  it('shows the connector as unavailable when its OAuth client is not configured', async () => {
    cfg.GOV_ERP_CLIENT_ID = undefined;
    const list = await (await call('GET', '/v1/connections')).json();
    expect(list.items[0].available).toBe(false);
    expect((await (await call('POST', '/v1/connections/erpnext/start')).json()).error.code).toBe('not_available');
  });

  it('only the dashboard may call these routes', async () => {
    expect((await call('GET', '/v1/connections', { as: 'mcp' })).status).toBe(403);
  });
});

describe('storage (FR-17 AC)', () => {
  it('the database holds no readable token, and the audit log holds no token at all', async () => {
    await connect();
    const dump = JSON.stringify((await db.query(
      `SELECT c.*, encode(secret, 'escape') AS s1, encode(iv, 'hex') AS s2 FROM connector_credentials c`)).rows);
    expect(dump).not.toMatch(/AT-\d+-secret|RT-\d+-secret/);
    const audit = JSON.stringify((await db.query('SELECT * FROM audit_events')).rows);
    expect(audit).not.toMatch(/secret/);
    expect(await outcomes()).toEqual(['connected']);
  });
});

describe('access tokens for approved actions', () => {
  it('returns the stored token while valid, and refreshes it shortly before expiry', async () => {
    await connect();
    const first = await vault().getAccessToken(ALICE, 'erpnext');
    expect(first).toEqual({ accessToken: expect.stringMatching(/^AT-/), externalUser: ALICE });
    expect(erp.refreshCalls).toBe(0);

    clock = new Date(clock.getTime() + 3600_000 - 60_000); // 1 minute left: refresh
    const second = await vault().getAccessToken(ALICE, 'erpnext');
    expect(second.accessToken).not.toBe(first.accessToken);
    expect(erp.refreshCalls).toBe(1);
    // The new token is stored: no second refresh.
    expect((await vault().getAccessToken(ALICE, 'erpnext')).accessToken).toBe(second.accessToken);
    expect(erp.refreshCalls).toBe(1);
  });

  it('a refused refresh deletes the credentials and asks the user to connect again', async () => {
    await connect();
    clock = new Date(clock.getTime() + 2 * 3600_000);
    erp.failRefresh = true;
    await expect(vault().getAccessToken(ALICE, 'erpnext')).rejects.toMatchObject({ code: 'not_connected' });
    expect((await db.query('SELECT 1 FROM connector_credentials')).rows).toHaveLength(0);
    expect(await outcomes()).toEqual(['connected', 'connection_expired']);
  });

  it('a user who never connected gets not_connected', async () => {
    await expect(vault().getAccessToken(BOB, 'erpnext')).rejects.toMatchObject({ code: 'not_connected', status: 409 });
  });
});

describe('disconnecting (FR-13) and offboarding (FR-14)', () => {
  it('deletes the credentials at once and revokes both tokens at ERPNext', async () => {
    await connect();
    const res = await call('DELETE', '/v1/connections/erpnext');
    expect(await res.json()).toEqual({ connector: 'erpnext', connected: false, removed: true });
    expect((await db.query('SELECT 1 FROM connector_credentials')).rows).toHaveLength(0);
    expect(erp.revoked.map((r) => r.split(':')[0])).toEqual(['refresh_token', 'access_token']);
    await expect(vault().getAccessToken(ALICE, 'erpnext')).rejects.toMatchObject({ code: 'not_connected' });
  });

  it('only an Admin can offboard a user, which removes all of their connections', async () => {
    await connect();
    expect((await call('DELETE', `/v1/admin/users/${ALICE}/connections`, { actor: BOB })).status).toBe(403);
    const res = await call('DELETE', `/v1/admin/users/${ALICE}/connections`, { actor: ADMIN });
    expect(await res.json()).toEqual({ user: ALICE, disconnected: ['erpnext'] });
    const audit = await db.query<{ actor_email: string; outcome: string }>(
      `SELECT actor_email, outcome FROM audit_events WHERE outcome = 'disconnected' AND id > $1`, [auditFrom]);
    expect(audit.rows).toEqual([{ actor_email: ADMIN, outcome: 'disconnected' }]);
  });
});
