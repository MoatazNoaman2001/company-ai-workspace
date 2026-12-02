import Link from 'next/link';
import { getHealth, getOverview } from '@/modules/admin/api';
import { requireAdmin } from '@/modules/auth/current-user';
import { PageHeader } from '@/shared/ui/PageHeader';
import { Stat } from '@/shared/ui/Stat';

export const metadata = { title: 'Admin' };

export default async function AdminOverviewPage() {
  const admin = await requireAdmin('/admin');
  const [o, h] = await Promise.all([getOverview(admin.email), getHealth(admin.email)]);
  const a = o.approvals30d;
  const calls = o.toolCalls7d.reduce((s, r) => s + r.count, 0);
  const failedCalls = o.toolCalls7d.filter((r) => r.outcome !== 'ok').reduce((s, r) => s + r.count, 0);
  const down = h.checks.filter((c) => !c.ok);
  const byConnector = new Map<string, number>();
  for (const r of o.toolCalls7d) byConnector.set(r.connector, (byConnector.get(r.connector) ?? 0) + r.count);

  return (
    <>
      <PageHeader title="Admin overview" intro="What the assistant did, what people confirmed, and whether every service is up." />
      <div className="stats">
        <Stat label="Waiting for confirmation" value={a.pending ?? 0} hint={<Link href="/admin/approvals?status=pending">see all</Link>} />
        <Stat label="Actions done (30 days)" value={a.executed ?? 0} hint={`${a.failed ?? 0} failed · ${a.rejected ?? 0} rejected · ${(a.expired ?? 0) + (a.stale ?? 0)} expired or out of date`} />
        <Stat label="Tool calls (7 days)" value={calls} hint={`${failedCalls} not ok · ${o.activeUsers7d} active user(s)`} />
        <Stat label="Services" value={down.length ? `${down.length} down` : 'All up'} hint={<Link href="/admin/health">{down.length ? down.map((d) => d.name).join(', ') : 'details'}</Link>} />
      </div>

      <section>
        <h2>Tool calls by connector (7 days)</h2>
        {o.toolCalls7d.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Connector</th><th>Outcome</th><th className="num">Calls</th><th className="num">Avg time</th></tr></thead>
              <tbody>
                {o.toolCalls7d.map((r) => (
                  <tr key={`${r.connector}|${r.outcome}`}>
                    <td>{r.connector}</td>
                    <td>{r.outcome}</td>
                    <td className="num">{r.count}</td>
                    <td className="num">{r.avgMs === null ? '' : `${r.avgMs} ms`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="empty">No tool calls in the last 7 days.</p>}
        <p className="muted small">
          {[...byConnector].map(([c, n]) => `${c}: ${n}`).join(' · ')}
          {' '}· <Link href="/admin/audit?kind=tool_call">Open in the audit log</Link>
        </p>
      </section>

      <section>
        <h2>Connected accounts for approved actions</h2>
        <p>{Object.entries(o.vaultConnections).map(([c, n]) => `${c}: ${n}`).join(' · ') || 'None yet.'} <Link href="/admin/connections">Manage</Link></p>
      </section>
    </>
  );
}
