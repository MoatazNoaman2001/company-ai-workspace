import { z } from 'zod';
import { listAllApprovals } from '@/modules/admin/api';
import { AdminApprovalsFilters, AdminApprovalsTable } from '@/modules/admin/ui/AdminApprovalsTable';
import { requireAdmin } from '@/modules/auth/current-user';
import { PageHeader } from '@/shared/ui/PageHeader';

export const metadata = { title: 'All approvals' };

const query = z.object({
  status: z.enum(['pending', 'approved', 'executing', 'executed', 'failed', 'rejected', 'expired', 'stale']).optional().catch(undefined),
  requester: z.string().trim().max(200).optional().catch(undefined),
});

export default async function AdminApprovalsPage({ searchParams }: PageProps<'/admin/approvals'>) {
  const admin = await requireAdmin('/admin/approvals');
  const raw = await searchParams;
  const f = query.parse({ status: raw.status || undefined, requester: raw.requester || undefined });
  const items = await listAllApprovals(admin.email, f);
  return (
    <>
      <PageHeader title="All approvals" intro="Every request the assistant prepared, for everyone. Open one to see its lines; pending requests can be rejected here." />
      <AdminApprovalsFilters status={f.status} requester={f.requester} />
      <AdminApprovalsTable items={items} />
      {items.length === 200 ? <p className="muted small">Showing the newest 200. Narrow the filters to see older ones.</p> : null}
    </>
  );
}
