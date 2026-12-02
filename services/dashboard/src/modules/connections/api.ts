import 'server-only';
import { gov } from '../governance/client';
import type { Connection } from '../governance/types';

export async function listConnections(email: string): Promise<Connection[]> {
  return (await gov<{ items: Connection[] }>(email, 'GET', '/v1/connections')).items;
}

/** Returns the provider's sign-in URL (authorization code + PKCE; the state is kept by governance-api). */
export async function startConnection(email: string, connector: string): Promise<string> {
  return (await gov<{ authorizeUrl: string }>(email, 'POST', `/v1/connections/${encodeURIComponent(connector)}/start`)).authorizeUrl;
}

export function completeConnection(email: string, connector: string, code: string, state: string): Promise<Connection> {
  return gov<Connection>(email, 'POST', `/v1/connections/${encodeURIComponent(connector)}/complete`, { code, state });
}

export function disconnect(email: string, connector: string): Promise<unknown> {
  return gov(email, 'DELETE', `/v1/connections/${encodeURIComponent(connector)}`);
}
