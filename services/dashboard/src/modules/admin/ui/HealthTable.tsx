import { dateTime } from '@/shared/format';
import { Badge } from '@/shared/ui/Badge';
import type { HealthReport } from '../../governance/types';

export function HealthTable({ report }: { report: HealthReport }) {
  return (
    <>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Service</th><th>Role</th><th>Status</th><th className="num">Time</th><th>Detail</th></tr></thead>
          <tbody>
            {report.checks.map((c) => (
              <tr key={c.name}>
                <td><code>{c.name}</code></td>
                <td>{c.role}</td>
                <td><Badge tone={c.ok ? 'ok' : 'bad'}>{c.ok ? 'Up' : 'Down'}</Badge></td>
                <td className="num">{c.ms} ms</td>
                <td className="muted">{c.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">Checked from inside the server network at {dateTime(report.checkedAt)}. The dashboard itself is up if you can read this.</p>
    </>
  );
}
