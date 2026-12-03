import { Suspense } from 'react';
import { PageHeader } from '@/components/app/page-header';
import { TableSkeleton } from '@/components/app/skeletons';
import { listAllApprovals } from '@/modules/admin/api';
import { RequestsTable } from '@/modules/approvals/ui/history-table';
import { requireAdmin } from '@/modules/auth/current-user';

export const metadata = { title: 'All approvals' };

const TAB_FOR_STATUS: Record<string, string> = { pending: 'pending', executed: 'done', failed: 'failed', rejected: 'closed', expired: 'closed', stale: 'closed' };

async function All({ admin, tab }: { admin: string; tab: string }) {
  const items = await listAllApprovals(admin, {});
  return (
    <div className="appear space-y-2">
      <RequestsTable items={items} showRequester initialTab={tab} emptyText="No requests yet." />
      {items.length === 200 ? <p className="text-muted-foreground text-xs">Showing the newest 200 requests.</p> : null}
    </div>
  );
}

export default async function AdminApprovalsPage({ searchParams }: PageProps<'/admin/approvals'>) {
  const admin = await requireAdmin('/admin/approvals');
  const status = (await searchParams).status;
  const tab = typeof status === 'string' ? TAB_FOR_STATUS[status] ?? 'all' : 'all';
  return (
    <div className="space-y-8">
      <PageHeader title="All approvals" description="Every change the assistant prepared, for everyone. Open one to see its lines and timeline; Admins can reject a waiting request." />
      <Suspense fallback={<TableSkeleton rows={8} cols={5} />}>
        <All admin={admin.email} tab={tab} />
      </Suspense>
    </div>
  );
}
