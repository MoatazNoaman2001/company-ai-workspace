import 'server-only';
import { gov } from '../governance/client';
import type { Approval } from '../governance/types';

/** My requests only: requester is always the signed-in user, even for Admins (who would otherwise get everyone's). */
export async function listMyApprovals(email: string): Promise<Approval[]> {
  const q = new URLSearchParams({ requester: email, limit: '100' });
  return (await gov<{ items: Approval[] }>(email, 'GET', `/v1/approvals?${q}`)).items;
}

export function getApproval(email: string, id: string): Promise<Approval> {
  return gov<Approval>(email, 'GET', `/v1/approvals/${encodeURIComponent(id)}`);
}

export function decide(email: string, id: string, decision: 'approve' | 'reject', reason?: string): Promise<Approval> {
  return gov<Approval>(email, 'POST', `/v1/approvals/${encodeURIComponent(id)}/decision`, { decision, reason });
}
