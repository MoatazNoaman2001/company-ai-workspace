import Link from 'next/link';
import { dateTime } from '@/shared/format';
import { Badge } from '@/shared/ui/Badge';
import type { AuditEvent } from '../../governance/types';

const tone = (outcome: string) =>
  ['ok', 'executed', 'connected', 'requested', 'approved'].includes(outcome) ? 'ok'
    : ['failed', 'error', 'forbidden', 'unauthorized', 'upstream', 'connect_refused'].includes(outcome) ? 'bad' : 'muted';

/** Details as short key=value pairs. They never contain tokens or file contents (governance-api rule). */
function details(d: Record<string, unknown>): string {
  return Object.entries(d ?? {})
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
    .join('  ')
    .slice(0, 240);
}

export function AuditTable({ events }: { events: AuditEvent[] }) {
  if (!events.length) return <p className="empty">No events match these filters.</p>;
  return (
    <div className="table-wrap">
      <table className="dense">
        <thead><tr><th>Time</th><th>Who</th><th>Kind</th><th>What</th><th>Outcome</th><th className="num">ms</th><th>Details</th></tr></thead>
        <tbody>
          {events.map((e) => (
            <tr key={e.id}>
              <td className="nowrap">{dateTime(e.ts)}</td>
              <td className="nowrap">{e.actor_email}</td>
              <td>{e.kind.replace('_', ' ')}</td>
              <td className="nowrap">
                {[e.connector, e.tool ?? e.action].filter(Boolean).join(' · ')}
                {e.request_id ? <> · <Link href={`/actions/${e.request_id}`}>request</Link></> : null}
              </td>
              <td><Badge tone={tone(e.outcome)}>{e.outcome}</Badge></td>
              <td className="num">{e.duration_ms ?? ''}</td>
              <td className="muted small mono">{details(e.details)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
