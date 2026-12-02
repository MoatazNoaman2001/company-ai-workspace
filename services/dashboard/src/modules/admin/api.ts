import 'server-only';
import { gov, govText } from '../governance/client';
import type { AdminConnection, Approval, ApprovalStatus, AuditEvent, HealthReport, Overview } from '../governance/types';
import { toGovernanceQuery, type AuditFilter } from './audit-filter';

// Every call runs as the signed-in Admin; governance-api checks the role again (@AdminOnly).

export const getOverview = (admin: string) => gov<Overview>(admin, 'GET', '/v1/admin/overview');
export const getHealth = (admin: string) => gov<HealthReport>(admin, 'GET', '/v1/admin/health');

export async function listAuditEvents(admin: string, f: AuditFilter, limit = 200): Promise<AuditEvent[]> {
  return (await gov<{ items: AuditEvent[] }>(admin, 'GET', `/v1/audit/events?${toGovernanceQuery(f, { limit: String(limit) })}`)).items;
}

export const exportAuditCsv = (admin: string, f: AuditFilter) =>
  govText(admin, `/v1/audit/events?${toGovernanceQuery(f, { format: 'csv', limit: '5000' })}`);

/** Everyone's requests (governance-api returns all of them only to Admins), optionally for one requester. */
export async function listAllApprovals(admin: string, f: { status?: ApprovalStatus; requester?: string }): Promise<Approval[]> {
  const q = new URLSearchParams({ limit: '200' });
  if (f.status) q.set('status', f.status);
  if (f.requester) q.set('requester', f.requester.toLowerCase());
  return (await gov<{ items: Approval[] }>(admin, 'GET', `/v1/approvals?${q}`)).items;
}

export async function listAllConnections(admin: string): Promise<AdminConnection[]> {
  return (await gov<{ items: AdminConnection[] }>(admin, 'GET', '/v1/admin/connections')).items;
}

export const revokeConnection = (admin: string, user: string, connector: string) =>
  gov(admin, 'DELETE', `/v1/admin/users/${encodeURIComponent(user)}/connections/${encodeURIComponent(connector)}`);

export const offboardUser = (admin: string, user: string) =>
  gov<{ user: string; disconnected: string[] }>(admin, 'DELETE', `/v1/admin/users/${encodeURIComponent(user)}/connections`);
