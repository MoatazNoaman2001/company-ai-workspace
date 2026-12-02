import { describe, expect, it } from 'vitest';
import { safeReturnPath, seal, unseal } from './session';

const SECRET = 's'.repeat(40);

describe('sealed cookies', () => {
  it('round-trips, and the token does not reveal the content', async () => {
    const t = await seal({ email: 'a@gmail.com' }, SECRET, 60, 'session');
    expect(t).not.toContain('gmail');
    expect(await unseal<{ email: string }>(t, SECRET, 'session')).toMatchObject({ email: 'a@gmail.com' });
  });
  it('rejects another purpose, another key, tampering and expiry', async () => {
    const t = await seal({ email: 'a@gmail.com' }, SECRET, 60, 'login');
    expect(await unseal(t, SECRET, 'session')).toBeNull();
    expect(await unseal(t, 'x'.repeat(40), 'login')).toBeNull();
    expect(await unseal(`${t.slice(0, -4)}AAAA`, SECRET, 'login')).toBeNull();
    expect(await unseal(await seal({}, SECRET, -10, 'login'), SECRET, 'login')).toBeNull();
    expect(await unseal(undefined, SECRET, 'login')).toBeNull();
  });
});

describe('safeReturnPath', () => {
  it('keeps same-site paths', () => {
    expect(safeReturnPath('/actions/123?x=1')).toBe('/actions/123?x=1');
  });
  it('refuses other sites and tricks', () => {
    for (const p of ['https://evil.example', '//evil.example', '/\\evil.example', 'actions', '', null, undefined]) {
      expect(safeReturnPath(p)).toBe('/actions');
    }
  });
});
