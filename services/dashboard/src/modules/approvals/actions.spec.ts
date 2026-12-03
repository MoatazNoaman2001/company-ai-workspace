import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GovernanceError } from '../governance/client';

const decide = vi.fn();
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('../auth/current-user', () => ({ requireUser: vi.fn(async () => ({ email: 'a@gmail.com', name: 'A', isAdmin: false })) }));
vi.mock('./api', () => ({ decide: (...a: unknown[]) => decide(...a) }));

const ID = '418e14ae-a7a9-49d4-baf2-7f16f5028621';
const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};

beforeEach(() => {
  decide.mockReset().mockResolvedValue({});
  Object.assign(process.env, { GOV_DASHBOARD_SECRET: 'd'.repeat(40) });
});

describe('decideAction', () => {
  it('confirms as the signed-in user', async () => {
    const { decideAction } = await import('./actions');
    decide.mockResolvedValueOnce({ status: 'executed', result: { quotation: 'SAL-QTN-2026-00003' } });
    expect(await decideAction({}, form({ id: ID, decision: 'approve' }))).toEqual({ ok: true, status: 'executed', created: 'SAL-QTN-2026-00003' });
    expect(decide).toHaveBeenCalledWith('a@gmail.com', ID, 'approve', undefined);
  });
  it('needs a reason to reject', async () => {
    const { decideAction } = await import('./actions');
    expect((await decideAction({}, form({ id: ID, decision: 'reject', reason: '  ' }))).error).toMatch(/reason/);
    expect(decide).not.toHaveBeenCalled();
  });
  it('asks to connect when the vault has no account, and relays other refusals', async () => {
    const { decideAction } = await import('./actions');
    decide.mockRejectedValueOnce(new GovernanceError(409, 'not_connected', 'Connect ERPNext in My connections.'));
    expect(await decideAction({}, form({ id: ID, decision: 'approve' }))).toEqual({ error: 'Connect ERPNext in My connections.', needsConnection: 'erpnext' });
    decide.mockRejectedValueOnce(new GovernanceError(409, 'stale', 'The record changed.'));
    expect(await decideAction({}, form({ id: ID, decision: 'approve' }))).toEqual({ error: 'The record changed.' });
  });
  it('ignores ids that are not request ids', async () => {
    const { decideAction } = await import('./actions');
    expect((await decideAction({}, form({ id: '../v1/me', decision: 'approve' }))).error).toBe('Unknown request.');
  });
});
