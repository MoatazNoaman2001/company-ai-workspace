import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { Config } from '../core/config.js';
import type { Db } from '../core/db.js';
import { HttpError } from '../core/errors.js';
import { APP_CONFIG, CLOCK, DB, OAUTH_PROVIDERS, type Clock } from '../core/tokens.js';
import { ProviderGrantError, type OAuthProvider, type TokenSet } from '../vault/providers.js';
import { VaultService } from '../vault/vault.service.js';

const STATE_TTL_MS = 10 * 60_000;
const b64url = (b: Buffer) => b.toString('base64url');
const sha256 = (s: string) => createHash('sha256').update(s).digest();

/**
 * The "Connect" flow (authorization code + PKCE) run on behalf of the dashboard:
 * start() gives the browser the provider's sign-in URL; the provider redirects back to the dashboard, which
 * passes code + state to complete(). The state is single use, expires in 10 minutes and is bound to the user,
 * so a code cannot be completed by someone else or replayed.
 */
@Injectable()
export class ConnectionsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CLOCK) private readonly now: Clock,
    @Inject(APP_CONFIG) private readonly cfg: Config,
    @Inject(OAUTH_PROVIDERS) private readonly providers: Map<string, OAuthProvider>,
    @Inject(VaultService) private readonly vault: VaultService,
  ) {}

  async list(email: string) {
    const connected = new Map((await this.vault.list(email)).map((c) => [c.connector, c]));
    return [...this.providers.values()].map((p) => {
      const c = connected.get(p.connector);
      return {
        connector: p.connector,
        label: p.label,
        available: this.available(p),
        connected: Boolean(c),
        account: c?.externalUser ?? null,
        connectedAt: c?.connectedAt ?? null,
      };
    });
  }

  async start(email: string, connector: string): Promise<{ authorizeUrl: string; expiresAt: Date }> {
    const p = this.usable(connector);
    const state = b64url(randomBytes(32));
    const verifier = b64url(randomBytes(32));
    const now = this.now();
    const expiresAt = new Date(now.getTime() + STATE_TTL_MS);
    await this.db.tx(async (q) => {
      await q.query('DELETE FROM oauth_states WHERE expires_at <= $1', [now]);
      await q.query(
        'INSERT INTO oauth_states (state_hash, user_email, connector, code_verifier, expires_at) VALUES ($1,$2,$3,$4,$5)',
        [sha256(state).toString('hex'), email, connector, verifier, expiresAt]);
    });
    return {
      authorizeUrl: p.authorizeUrl({ state, codeChallenge: b64url(sha256(verifier)), redirectUri: this.redirectUri(connector) }),
      expiresAt,
    };
  }

  async complete(email: string, connector: string, code: string, state: string) {
    const p = this.usable(connector);
    const now = this.now();
    const { rows } = await this.db.query<{ code_verifier: string }>(
      `DELETE FROM oauth_states WHERE state_hash = $1 AND user_email = $2 AND connector = $3 AND expires_at > $4
       RETURNING code_verifier`,
      [sha256(state).toString('hex'), email, connector, now]);
    if (!rows[0]) {
      throw new HttpError(400, 'invalid_state', 'This sign-in link expired or was already used. Click Connect again.');
    }

    let tokens: TokenSet;
    let account: string;
    try {
      tokens = await p.exchangeCode({ code, codeVerifier: rows[0].code_verifier, redirectUri: this.redirectUri(connector) });
      account = await p.whoami(tokens.accessToken);
    } catch (err) {
      if (err instanceof ProviderGrantError) throw new HttpError(400, 'grant_refused', `${p.label} refused the sign-in. Click Connect again.`);
      throw new HttpError(502, 'provider_unavailable', `${p.label} is not reachable right now. Try again later.`);
    }

    // D12 identity rule: the account must be the user's own (production). The demo server allows any account.
    if (this.cfg.ERP_REQUIRE_MATCHING_EMAIL && account.toLowerCase() !== email) {
      if (tokens.refreshToken) await p.revoke(tokens.refreshToken, 'refresh_token');
      await p.revoke(tokens.accessToken, 'access_token');
      await this.db.tx((q) => this.vault.audit(q, email, connector, 'connect_refused', { account, reason: 'account_mismatch' }));
      throw new HttpError(403, 'account_mismatch', `You signed in to ${p.label} as ${account}, not as ${email}. Sign in with your own account.`);
    }

    await this.db.tx(async (q) => {
      await this.vault.save(q, email, connector, account, tokens);
      await this.vault.audit(q, email, connector, 'connected', { account, scopes: tokens.scope ?? null });
    });
    return (await this.list(email)).find((c) => c.connector === connector)!;
  }

  private available(p: OAuthProvider) {
    return p.configured && Boolean(this.cfg.DASHBOARD_URL);
  }

  private usable(connector: string): OAuthProvider {
    const p = this.vault.provider(connector);
    if (!this.available(p)) throw new HttpError(409, 'not_available', `${p.label} connections are not set up on this server.`);
    return p;
  }

  private redirectUri(connector: string) {
    return `${this.cfg.DASHBOARD_URL!.replace(/\/$/, '')}/connections/${connector}/callback`;
  }
}
