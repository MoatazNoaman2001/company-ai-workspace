import { dateTime } from '@/shared/format';
import { Badge } from '@/shared/ui/Badge';
import type { Connection } from '../../governance/types';
import { connectAction, disconnectAction } from '../actions';

const WHAT: Record<string, string> = {
  erpnext: 'Lets actions you confirm (like a draft quotation) run in ERPNext as you. Reading in chat uses the separate ERPNext connection in the chat’s MCP menu.',
};

export function ConnectionCard({ c, next }: { c: Connection; next?: string }) {
  return (
    <div className="card">
      <div className="card-top">
        <span className="card-title">{c.label}</span>
        {c.connected ? <Badge tone="ok">Connected</Badge> : c.available ? <Badge tone="muted">Not connected</Badge> : <Badge tone="bad">Not set up</Badge>}
      </div>
      <p className="muted small">{WHAT[c.connector] ?? ''}</p>
      {c.connected ? (
        <p className="small">Signed in as <strong>{c.account}</strong> since {dateTime(c.connectedAt)}.</p>
      ) : null}
      <div className="buttons">
        {c.connected ? (
          <form action={disconnectAction}>
            <input type="hidden" name="connector" value={c.connector} />
            <button className="btn" type="submit">Disconnect</button>
          </form>
        ) : c.available ? (
          <form action={connectAction}>
            <input type="hidden" name="connector" value={c.connector} />
            <input type="hidden" name="next" value={next ?? '/connections'} />
            <button className="btn btn-primary" type="submit">Connect {c.label}</button>
          </form>
        ) : null}
      </div>
    </div>
  );
}
