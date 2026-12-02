import Link from 'next/link';
import { dateTime, money } from '@/shared/format';
import { Badge } from '@/shared/ui/Badge';
import { actionLabel, STATUS } from '../../approvals/status';
import type { Approval, ApprovalStatus } from '../../governance/types';

const total = (a: Approval) => (typeof (a.after as { total?: unknown } | null)?.total === 'number' ? money((a.after as { total: number }).total) : '');

export function AdminApprovalsFilters({ status, requester }: { status?: ApprovalStatus; requester?: string }) {
  return (
    <form className="filters" method="get">
      <label>Status
        <select name="status" defaultValue={status ?? ''}>
          <option value="">All</option>
          {(Object.keys(STATUS) as ApprovalStatus[]).map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
        </select>
      </label>
      <label>Requester<input name="requester" type="search" defaultValue={requester ?? ''} placeholder="email" /></label>
      <div className="filter-buttons">
        <button className="btn btn-primary" type="submit">Filter</button>
        <a className="btn" href="/admin/approvals">Clear</a>
      </div>
    </form>
  );
}

export function AdminApprovalsTable({ items }: { items: Approval[] }) {
  if (!items.length) return <p className="empty">No requests match.</p>;
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>Requested</th><th>Requester</th><th>What</th><th className="num">Amount</th><th>Risk</th><th>Status</th></tr></thead>
        <tbody>
          {items.map((a) => (
            <tr key={a.id}>
              <td className="nowrap">{dateTime(a.createdAt)}</td>
              <td className="nowrap">{a.requester}</td>
              <td><Link href={`/actions/${a.id}`}>{a.summary}</Link><div className="muted small">{actionLabel(a.connector, a.action)}</div></td>
              <td className="num nowrap">{total(a)}</td>
              <td className="cap">{a.riskLevel}</td>
              <td><Badge tone={STATUS[a.status].tone}>{STATUS[a.status].label}</Badge></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
