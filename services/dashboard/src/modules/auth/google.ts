import 'server-only';
import * as oidc from 'openid-client';
import { env } from '../config/env';

let config: Promise<oidc.Configuration> | undefined;

/** Google's OIDC configuration (discovered once, retried after a failure). */
function google(): Promise<oidc.Configuration> {
  const e = env();
  config ??= oidc.discovery(new URL('https://accounts.google.com'), e.GOOGLE_CLIENT_ID, e.GOOGLE_CLIENT_SECRET).catch((err) => {
    config = undefined;
    throw err;
  });
  return config;
}

export const redirectUri = () => `${env().DASHBOARD_URL}/auth/callback`;

export interface LoginState {
  verifier: string;
  state: string;
  nonce: string;
  next: string;
}

/** Authorization code + PKCE + state + nonce. */
export async function startLogin(next: string): Promise<{ url: string; login: LoginState }> {
  const verifier = oidc.randomPKCECodeVerifier();
  const login: LoginState = { verifier, state: oidc.randomState(), nonce: oidc.randomNonce(), next };
  const url = oidc.buildAuthorizationUrl(await google(), {
    redirect_uri: redirectUri(),
    scope: 'openid email profile',
    code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
    code_challenge_method: 'S256',
    state: login.state,
    nonce: login.nonce,
    prompt: 'select_account',
  });
  return { url: url.href, login };
}

/** Exchanges the code and verifies the ID token (signature, issuer, audience, nonce). */
export async function finishLogin(callbackUrl: URL, login: LoginState) {
  const tokens = await oidc.authorizationCodeGrant(await google(), callbackUrl, {
    pkceCodeVerifier: login.verifier,
    expectedState: login.state,
    expectedNonce: login.nonce,
    idTokenExpected: true,
  });
  const c = tokens.claims()!;
  return {
    email: typeof c.email === 'string' ? c.email.toLowerCase() : undefined,
    emailVerified: c.email_verified === true,
    name: typeof c.name === 'string' ? c.name : '',
  };
}
