import { LockKeyhole } from 'lucide-react';
import { Suspense } from 'react';
import { PageHeader } from '@/components/app/page-header';
import { TableSkeleton } from '@/components/app/skeletons';
import { parseAuditFilter, type AuditFilter } from '@/modules/admin/audit-filter';
import { listAuditEvents } from '@/modules/admin/api';
import { AuditFilters } from '@/modules/admin/ui/audit-filters';
import { AuditTable } from '@/modules/admin/ui/audit-table';
import { requireAdmin } from '@/modules/auth/current-user';

export const metadata = { title: 'Audit log' };

const LIMIT = 500;

async function Events({ admin, f }: { admin: string; f: AuditFilter }) {
  const events = await listAuditEvents(admin, f, LIMIT);
  return <div className="appear"><AuditTable events={events} limit={LIMIT} /></div>;
}

export default async function AuditPage({ searchParams }: PageProps<'/admin/audit'>) {
  const admin = await requireAdmin('/admin/audit');
  const f = parseAuditFilter(await searchParams);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit log"
        description={<span className="inline-flex items-center gap-1.5"><LockKeyhole className="size-3.5" /> Every tool call, approval and connection, newest first (FR-12). Entries cannot be changed or deleted, not even by the system itself.</span>}
      />
      <AuditFilters f={f} />
      {/* A new filter shows the skeleton again: the key changes with the query. */}
      <Suspense key={JSON.stringify(f)} fallback={<TableSkeleton rows={10} cols={5} />}>
        <Events admin={admin.email} f={f} />
      </Suspense>
    </div>
  );
}
