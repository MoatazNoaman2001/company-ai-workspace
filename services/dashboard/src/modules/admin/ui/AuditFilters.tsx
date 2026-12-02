import { AUDIT_KINDS, toPageQuery, type AuditFilter } from '../audit-filter';

/** A plain GET form: filters live in the URL, so a filtered view can be bookmarked or shared with another Admin. */
export function AuditFilters({ f }: { f: AuditFilter }) {
  const qs = toPageQuery(f);
  return (
    <form className="filters" method="get">
      <label>User<input name="actor" type="search" defaultValue={f.actor ?? ''} placeholder="email" /></label>
      <label>Connector<input name="connector" type="search" defaultValue={f.connector ?? ''} placeholder="erpnext, google-workspace" /></label>
      <label>Kind
        <select name="kind" defaultValue={f.kind ?? ''}>
          <option value="">All</option>
          {AUDIT_KINDS.map((k) => <option key={k} value={k}>{k.replace('_', ' ')}</option>)}
        </select>
      </label>
      <label>From<input name="from" type="date" defaultValue={f.from ?? ''} /></label>
      <label>To<input name="to" type="date" defaultValue={f.to ?? ''} /></label>
      <div className="filter-buttons">
        <button className="btn btn-primary" type="submit">Filter</button>
        <a className="btn" href="/admin/audit">Clear</a>
        <a className="btn" href={`/admin/audit/export${qs ? `?${qs}` : ''}`}>Export CSV</a>
      </div>
    </form>
  );
}
