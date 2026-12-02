import type { Config } from '../core/config.js';
import type { FetchFn } from '../core/tokens.js';

export interface TokenSet {
  accessToken: string;
  refreshToken?: string;
  /** Seconds. */
  expiresIn?: number;
  scope?: string;
}

/** The provider refused a code or refresh token (expired, revoked): the user must connect again. */
export class ProviderGrantError extends Error {}
/** The provider is down or answered something unexpected. */
export class ProviderUnavailableError extends Error {}

/** One connector's OAuth server, as the vault needs it. */
export interface OAuthProvider {
  connector: string;
  label: string;
  /** False when its client id/secret or URLs are not configured; the connector then shows as unavailable. */
  configured: boolean;
  authorizeUrl(p: { state: string; codeChallenge: string; redirectUri: string }): string;
  exchangeCode(p: { code: string; codeVerifier: string; redirectUri: string }): Promise<TokenSet>;
  refresh(refreshToken: string): Promise<TokenSet>;
  /** Best effort; never throws. */
  revoke(token: string, hint: 'access_token' | 'refresh_token'): Promise<void>;
  /** The provider account the token belongs to. */
  whoami(accessToken: string): Promise<string>;
}

const M = '/api/method/frappe.integrations.oauth2';

/**
 * ERPNext (Frappe) OAuth 2 provider (D13): authorization code + PKCE S256, client_secret_post, refresh tokens.
 * The browser goes to ERP_PUBLIC_URL; server-to-server calls use ERP_URL on the internal network.
 */
export class ErpNextProvider implements OAuthProvider {
  readonly connector = 'erpnext';
  readonly label = 'ERPNext';

  constructor(
    private readonly cfg: Pick<Config, 'ERP_URL' | 'ERP_PUBLIC_URL' | 'GOV_ERP_CLIENT_ID' | 'GOV_ERP_CLIENT_SECRET'>,
    private readonly fetchFn: FetchFn,
  ) {}

  get configured(): boolean {
    return Boolean(this.cfg.ERP_PUBLIC_URL && this.cfg.GOV_ERP_CLIENT_ID && this.cfg.GOV_ERP_CLIENT_SECRET);
  }

  authorizeUrl(p: { state: string; codeChallenge: string; redirectUri: string }): string {
    const q = new URLSearchParams({
      client_id: this.cfg.GOV_ERP_CLIENT_ID!, response_type: 'code', scope: 'all openid', redirect_uri: p.redirectUri,
      state: p.state, code_challenge: p.codeChallenge, code_challenge_method: 'S256',
    });
    return `${this.cfg.ERP_PUBLIC_URL!.replace(/\/$/, '')}${M}.authorize?${q}`;
  }

  exchangeCode(p: { code: string; codeVerifier: string; redirectUri: string }): Promise<TokenSet> {
    return this.token({ grant_type: 'authorization_code', code: p.code, redirect_uri: p.redirectUri, code_verifier: p.codeVerifier });
  }

  refresh(refreshToken: string): Promise<TokenSet> {
    return this.token({ grant_type: 'refresh_token', refresh_token: refreshToken });
  }

  async revoke(token: string, hint: 'access_token' | 'refresh_token'): Promise<void> {
    try {
      await this.fetchFn(`${this.base}${M}.revoke_token`, {
        method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token, token_type_hint: hint, ...this.client() }).toString(),
      });
    } catch {
      // Best effort: the local copy is deleted either way.
    }
  }

  async whoami(accessToken: string): Promise<string> {
    const res = await this.call(`${this.base}/api/method/frappe.auth.get_logged_user`, { headers: { authorization: `Bearer ${accessToken}` } });
    if (res.status === 401 || res.status === 403) throw new ProviderGrantError('ERPNext did not accept the new token.');
    const body = (await res.json().catch(() => null)) as { message?: unknown } | null;
    if (!res.ok || typeof body?.message !== 'string') throw new ProviderUnavailableError(`ERPNext answered ${res.status}.`);
    return body.message;
  }

  private get base() {
    return this.cfg.ERP_URL.replace(/\/$/, '');
  }

  private client() {
    return { client_id: this.cfg.GOV_ERP_CLIENT_ID!, client_secret: this.cfg.GOV_ERP_CLIENT_SECRET! };
  }

  private async call(url: string, init: RequestInit): Promise<Response> {
    try {
      return await this.fetchFn(url, init);
    } catch {
      throw new ProviderUnavailableError('ERPNext is not reachable.');
    }
  }

  private async token(params: Record<string, string>): Promise<TokenSet> {
    const res = await this.call(`${this.base}${M}.get_token`, {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ ...params, ...this.client() }).toString(),
    });
    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (res.ok && typeof body?.access_token === 'string') {
      return {
        accessToken: body.access_token,
        refreshToken: typeof body.refresh_token === 'string' ? body.refresh_token : undefined,
        expiresIn: typeof body.expires_in === 'number' ? body.expires_in : undefined,
        scope: typeof body.scope === 'string' ? body.scope : undefined,
      };
    }
    if (res.status === 400 || res.status === 401) throw new ProviderGrantError('ERPNext refused the grant.');
    throw new ProviderUnavailableError(`ERPNext token endpoint answered ${res.status}.`);
  }
}
