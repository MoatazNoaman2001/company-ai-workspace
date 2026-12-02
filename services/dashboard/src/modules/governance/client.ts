import 'server-only';
import { env } from '../config/env';

/** An error from governance-api. `message` is written for end users and safe to show. */
export class GovernanceError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
  }
}

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * The dashboard's only way to reach governance-api: server side, with the dashboard's service secret and the
 * signed-in user's email (X-Actor-Email). governance-api decides what that user may see and do.
 */
export async function gov<T>(
  actorEmail: string,
  method: 'GET' | 'POST' | 'DELETE',
  path: string,
  body?: unknown,
  fetchFn: FetchFn = fetch,
): Promise<T> {
  const e = env();
  let res: Response;
  try {
    res = await fetchFn(`${e.GOVERNANCE_URL.replace(/\/$/, '')}${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        'x-service-name': 'dashboard',
        'x-service-secret': e.GOV_DASHBOARD_SECRET,
        'x-actor-email': actorEmail,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new GovernanceError(503, 'unreachable', 'The governance service is not reachable right now. Try again in a minute.');
  }
  const json = (await res.json().catch(() => null)) as (T & { error?: { code?: string; message?: string } }) | null;
  if (res.ok) return json as T;
  throw new GovernanceError(res.status, json?.error?.code ?? 'error', json?.error?.message ?? `Request failed (${res.status}).`);
}

/** Same as gov(), for text answers (the audit CSV export). */
export async function govText(actorEmail: string, path: string, fetchFn: FetchFn = fetch): Promise<string> {
  const e = env();
  let res: Response;
  try {
    res = await fetchFn(`${e.GOVERNANCE_URL.replace(/\/$/, '')}${path}`, {
      headers: { 'x-service-name': 'dashboard', 'x-service-secret': e.GOV_DASHBOARD_SECRET, 'x-actor-email': actorEmail },
      cache: 'no-store',
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new GovernanceError(503, 'unreachable', 'The governance service is not reachable right now. Try again in a minute.');
  }
  if (!res.ok) throw new GovernanceError(res.status, 'error', `Request failed (${res.status}).`);
  return res.text();
}
