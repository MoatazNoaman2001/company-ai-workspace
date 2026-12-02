import { beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
  Object.assign(process.env, {
    DASHBOARD_URL: 'https://dash.example', GOVERNANCE_URL: 'http://gov:8080', GOV_DASHBOARD_SECRET: 'd'.repeat(40),
    GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret', SESSION_SECRET: 's'.repeat(40), ALLOWED_EMAIL_DOMAINS: 'gmail.com',
  });
});

describe('gov()', () => {
  it('sends the dashboard secret and the signed-in user, server side', async () => {
    const { gov } = await import('./client');
    const fetchFn = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify({ ok: 1 })));
    expect(await gov('a@gmail.com', 'GET', '/v1/me', undefined, fetchFn)).toEqual({ ok: 1 });
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('http://gov:8080/v1/me');
    expect(init!.headers).toMatchObject({ 'x-service-name': 'dashboard', 'x-service-secret': 'd'.repeat(40), 'x-actor-email': 'a@gmail.com' });
  });
  it('turns error bodies into GovernanceError with the safe message', async () => {
    const { gov, GovernanceError } = await import('./client');
    const fetchFn = async () => new Response(JSON.stringify({ error: { code: 'not_connected', message: 'Connect ERPNext first.' } }), { status: 409 });
    const err = await gov('a@gmail.com', 'POST', '/v1/x', {}, fetchFn).catch((e) => e);
    expect(err).toBeInstanceOf(GovernanceError);
    expect(err).toMatchObject({ status: 409, code: 'not_connected', message: 'Connect ERPNext first.' });
  });
  it('reports an unreachable service plainly', async () => {
    const { gov } = await import('./client');
    const err = await gov('a@gmail.com', 'GET', '/v1/me', undefined, async () => { throw new Error('ECONNREFUSED'); }).catch((e) => e);
    expect(err).toMatchObject({ code: 'unreachable' });
  });
});
