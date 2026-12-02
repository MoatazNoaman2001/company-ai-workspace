import { parseAuditFilter } from '@/modules/admin/audit-filter';
import { listAuditEvents } from '@/modules/admin/api';
import { AuditFilters } from '@/modules/admin/ui/AuditFilters';
import { AuditTable } from '@/modules/admin/ui/AuditTable';
import { requireAdmin } from '@/modules/auth/current-user';
import { PageHeader } from '@/shared/ui/PageHeader';

export const metadata = { title: 'Audit log' };

const LIMIT = 200;

export default async function AuditPage({ searchParams }: PageProps<'/admin/audit'>) {
  const admin = await requireAdmin('/admin/audit');
  const f = parseAuditFilter(await searchParams);
  const events = await listAuditEvents(admin.email, f, LIMIT);
  return (
    <>
      <PageHeader title="Audit log" intro="Every tool call, approval and connection, newest first (FR-12). Entries cannot be changed or deleted, not even by the system itself." />
      <AuditFilters f={f} />
      <AuditTable events={events} />
      {events.length === LIMIT ? <p className="muted small">Showing the newest {LIMIT}. Narrow the filters, or export CSV (up to 5,000 rows).</p> : null}
    </>
  );
}
