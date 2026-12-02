import Link from 'next/link';
import { dateTime, money, timeLeft } from '@/shared/format';
import { Badge } from '@/shared/ui/Badge';
import type { Approval } from '../../governance/types';
import { actionLabel, STATUS } from '../status';

const total = (a: Approval) => (a.after && typeof (a.after as { total?: unknown }).total === 'number' ? money((a.after as { total: number }).total) : '');

export function PendingList({ items }: { items: Approval[] }) {
  if (!items.length) return <p className="empty">Nothing is waiting for you. When the assistant prepares a change, it appears here.</p>;
  return (
    <ul className="cards">
      {items.map((a) => (
        <li key={a.id}>
          <Link href={`/actions/${a.id}`} className="card card-link">
            <div className="card-top">
              <span className="eyebrow">{actionLabel(a.connector, a.action)}</span>
              <span className="muted small">expires {timeLeft(a.expiresAt)}</span>
            </div>
            <div className="card-title">{a.summary}</div>
            <div className="card-bottom">
              <span className="amount">{total(a)}</span>
              <span className="go">Review →</span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function HistoryTable({ items }: { items: Approval[] }) {
  if (!items.length) return <p className="empty">No earlier requests.</p>;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr><th>Requested</th><th>What</th><th className="num">Amount</th><th>Status</th></tr>
        </thead>
        <tbody>
          {items.map((a) => (
            <tr key={a.id}>
              <td className="nowrap">{dateTime(a.createdAt)}</td>
              <td><Link href={`/actions/${a.id}`}>{a.summary}</Link></td>
              <td className="num nowrap">{total(a)}</td>
              <td><Badge tone={STATUS[a.status].tone}>{STATUS[a.status].label}</Badge></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
