import { dateTime } from '@/shared/format';
import type { AdminConnection } from '../../governance/types';
import { revokeConnectionAction } from '../actions';

export function ConnectionsTable({ items }: { items: AdminConnection[] }) {
  if (!items.length) return <p className="empty">Nobody has connected an account for approved actions yet.</p>;
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>User</th><th>Connector</th><th>Signed in as</th><th>Connected</th><th>Last refresh</th><th /></tr></thead>
        <tbody>
          {items.map((c) => (
            <tr key={`${c.user}|${c.connector}`}>
              <td>{c.user}</td>
              <td>{c.connector}</td>
              <td>{c.externalUser}{c.externalUser.toLowerCase() !== c.user ? <span className="muted small"> (different account)</span> : null}</td>
              <td className="nowrap">{dateTime(c.connectedAt)}</td>
              <td className="nowrap">{dateTime(c.refreshedAt) || '—'}</td>
              <td>
                <form action={revokeConnectionAction}>
                  <input type="hidden" name="user" value={c.user} />
                  <input type="hidden" name="connector" value={c.connector} />
                  <button className="btn btn-small" type="submit">Revoke</button>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
