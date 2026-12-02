import { Inject, Injectable } from '@nestjs/common';
import { recordAudit } from '../audit/audit.store.js';
import type { Config } from '../core/config.js';
import type { Db, Queryable } from '../core/db.js';
import { HttpError } from '../core/errors.js';
import { APP_CONFIG, CLOCK, DB, OAUTH_PROVIDERS, type Clock } from '../core/tokens.js';
import { VaultKeyError, type KeyRing } from './key-ring.js';
import { ProviderGrantError, ProviderUnavailableError, type OAuthProvider, type TokenSet } from './providers.js';

interface CredentialRow {
  user_email: string;
  connector: string;
  external_user: string;
  scopes: string | null;
  key_version: number;
  iv: Uint8Array;
  secret: Uint8Array;
  access_expires_at: Date | null;
  connected_at: Date;
  refreshed_at: Date | null;
}

interface Tokens {
  accessToken: string;
  refreshToken?: string;
}

export interface ConnectionInfo {
  connector: string;
  externalUser: string;
  scopes: string | null;
  connectedAt: Date;
}

/** Refresh when the access token has less than this left, so it cannot expire mid-action. */
const REFRESH_MARGIN_MS = 120_000;

/**
 * FR-17 token vault: the only place that keeps users' connector credentials, encrypted (KeyRing).
 * Nothing here ever returns, logs or audits a token, except getAccessToken() to in-process action handlers.
 */
@Injectable()
export class VaultService {
  private readonly keys: KeyRing;

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CLOCK) private readonly now: Clock,
    @Inject(APP_CONFIG) cfg: Config,
    @Inject(OAUTH_PROVIDERS) private readonly providers: Map<string, OAuthProvider>,
  ) {
    this.keys = cfg.vaultKeys;
  }

  provider(connector: string): OAuthProvider {
    const p = this.providers.get(connector);
    if (!p) throw new HttpError(404, 'unknown_connector', 'Unknown connector.');
    return p;
  }

  async save(q: Queryable, email: string, connector: string, externalUser: string, t: TokenSet): Promise<void> {
    const now = this.now();
    const sealed = this.seal(email, connector, { accessToken: t.accessToken, refreshToken: t.refreshToken });
    await q.query(
      `INSERT INTO connector_credentials
         (user_email, connector, external_user, scopes, key_version, iv, secret, access_expires_at, connected_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (user_email, connector) DO UPDATE SET external_user = $3, scopes = $4, key_version = $5, iv = $6,
         secret = $7, access_expires_at = $8, connected_at = $9, refreshed_at = NULL`,
      [email, connector, externalUser, t.scope ?? null, sealed.keyVersion, sealed.iv, sealed.secret, expiry(now, t), now],
    );
  }

  async list(email: string): Promise<ConnectionInfo[]> {
    const { rows } = await this.db.query<CredentialRow>(
      'SELECT connector, external_user, scopes, connected_at FROM connector_credentials WHERE user_email = $1', [email]);
    return rows.map((r) => ({ connector: r.connector, externalUser: r.external_user, scopes: r.scopes, connectedAt: r.connected_at }));
  }

  /** Admin view (FR-13): every stored connection, never the secrets. */
  async listAll(): Promise<(ConnectionInfo & { user: string; refreshedAt: Date | null; accessExpiresAt: Date | null })[]> {
    const { rows } = await this.db.query<CredentialRow>(
      `SELECT user_email, connector, external_user, scopes, connected_at, refreshed_at, access_expires_at
         FROM connector_credentials ORDER BY user_email, connector`);
    return rows.map((r) => ({
      user: r.user_email, connector: r.connector, externalUser: r.external_user, scopes: r.scopes,
      connectedAt: r.connected_at, refreshedAt: r.refreshed_at, accessExpiresAt: r.access_expires_at,
    }));
  }

  /**
   * A valid access token for this user's account, refreshed if needed. For action handlers only.
   * The row is locked while refreshing, so two parallel actions cannot both spend the same refresh token.
   */
  async getAccessToken(email: string, connector: string): Promise<{ accessToken: string; externalUser: string }> {
    const provider = this.provider(connector);
    const out = await this.db.tx(async (q) => {
      const { rows } = await q.query<CredentialRow>(
        'SELECT * FROM connector_credentials WHERE user_email = $1 AND connector = $2 FOR UPDATE', [email, connector]);
      const row = rows[0];
      if (!row) return { missing: true as const };
      let tokens: Tokens;
      try {
        tokens = this.open(row);
      } catch (err) {
        if (!(err instanceof VaultKeyError)) throw err;
        await this.remove(q, row, email, 'unreadable');
        return { missing: true as const };
      }
      const now = this.now();
      if (!row.access_expires_at || row.access_expires_at.getTime() - now.getTime() > REFRESH_MARGIN_MS) {
        return { accessToken: tokens.accessToken, externalUser: row.external_user };
      }
      if (!tokens.refreshToken) {
        await this.remove(q, row, email, 'expired');
        return { missing: true as const };
      }
      let fresh: TokenSet;
      try {
        fresh = await provider.refresh(tokens.refreshToken);
      } catch (err) {
        if (err instanceof ProviderGrantError) {
          await this.remove(q, row, email, 'expired');
          return { missing: true as const };
        }
        if (err instanceof ProviderUnavailableError) throw new HttpError(502, 'provider_unavailable', `${provider.label} is not reachable right now. Try again later.`);
        throw err;
      }
      // Providers may or may not rotate refresh tokens; keep the old one when no new one is sent.
      const sealed = this.seal(email, connector, { accessToken: fresh.accessToken, refreshToken: fresh.refreshToken ?? tokens.refreshToken });
      await q.query(
        `UPDATE connector_credentials SET key_version = $3, iv = $4, secret = $5, access_expires_at = $6, refreshed_at = $7
          WHERE user_email = $1 AND connector = $2`,
        [email, connector, sealed.keyVersion, sealed.iv, sealed.secret, expiry(now, fresh), now],
      );
      return { accessToken: fresh.accessToken, externalUser: row.external_user };
    });
    if ('missing' in out) {
      throw new HttpError(409, 'not_connected', `Your ${provider.label} account is not connected (or the connection expired). Connect it in My connections, then try again.`);
    }
    return out;
  }

  /** FR-13: deletes the stored credentials now and revokes them at the provider (best effort). */
  async disconnect(email: string, connector: string, actorEmail: string): Promise<boolean> {
    const provider = this.provider(connector);
    const row = await this.db.tx(async (q) => {
      const { rows } = await q.query<CredentialRow>(
        'DELETE FROM connector_credentials WHERE user_email = $1 AND connector = $2 RETURNING *', [email, connector]);
      if (rows[0]) await this.audit(q, actorEmail, connector, 'disconnected', { user: email, externalUser: rows[0].external_user });
      return rows[0];
    });
    if (!row) return false;
    await this.revokeAtProvider(provider, row);
    return true;
  }

  /** FR-14 offboarding: every connector of one user. */
  async disconnectAll(email: string, actorEmail: string): Promise<string[]> {
    const { rows } = await this.db.query<CredentialRow>('SELECT connector FROM connector_credentials WHERE user_email = $1', [email]);
    const done: string[] = [];
    for (const r of rows) if (await this.disconnect(email, r.connector, actorEmail)) done.push(r.connector);
    return done;
  }

  async audit(q: Queryable, actorEmail: string, connector: string, outcome: string, details: Record<string, unknown> = {}) {
    await recordAudit(q, { ts: this.now(), kind: 'connection', actorEmail, connector, outcome, details });
  }

  private async revokeAtProvider(provider: OAuthProvider, row: CredentialRow) {
    let tokens: Tokens;
    try {
      tokens = this.open(row);
    } catch {
      return; // unreadable: nothing to revoke with
    }
    if (tokens.refreshToken) await provider.revoke(tokens.refreshToken, 'refresh_token');
    await provider.revoke(tokens.accessToken, 'access_token');
  }

  private async remove(q: Queryable, row: CredentialRow, email: string, reason: 'expired' | 'unreadable') {
    await q.query('DELETE FROM connector_credentials WHERE user_email = $1 AND connector = $2', [email, row.connector]);
    await this.audit(q, email, row.connector, `connection_${reason}`, { externalUser: row.external_user });
  }

  private seal(email: string, connector: string, t: Tokens) {
    return this.keys.seal(JSON.stringify(t), aad(email, connector));
  }

  private open(row: CredentialRow): Tokens {
    const text = this.keys.open(
      { keyVersion: row.key_version, iv: Buffer.from(row.iv), secret: Buffer.from(row.secret) },
      aad(row.user_email, row.connector),
    );
    return JSON.parse(text) as Tokens;
  }
}

const aad = (email: string, connector: string) => `connector_credentials|${email}|${connector}`;
const expiry = (now: Date, t: TokenSet) => (t.expiresIn ? new Date(now.getTime() + t.expiresIn * 1000) : null);
