import { listMyApprovals } from '@/modules/approvals/api';
import { HistoryTable, PendingList } from '@/modules/approvals/ui/ApprovalList';
import { requireUser } from '@/modules/auth/current-user';
import { PageHeader } from '@/shared/ui/PageHeader';

export const metadata = { title: 'My pending actions' };

export default async function ActionsPage() {
  const user = await requireUser('/actions');
  const items = await listMyApprovals(user.email);
  const pending = items.filter((a) => a.status === 'pending');
  const history = items.filter((a) => a.status !== 'pending');
  return (
    <>
      <PageHeader title="My pending actions" intro="The assistant never changes anything by itself. It prepares a change, and it waits here until you confirm it." />
      <section>
        <h2>Waiting for you <span className="count">{pending.length}</span></h2>
        <PendingList items={pending} />
      </section>
      <section>
        <h2>History</h2>
        <HistoryTable items={history} />
      </section>
    </>
  );
}
