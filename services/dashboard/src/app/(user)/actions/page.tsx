import { MessageSquare } from 'lucide-react';
import { Suspense } from 'react';
import { PageHeader, Section } from '@/components/app/page-header';
import { Button } from '@/components/ui/button';
import { listMyApprovals } from '@/modules/approvals/api';
import { RequestsTable } from '@/modules/approvals/ui/history-table';
import { RequestsSkeleton } from '@/modules/approvals/ui/skeletons';
import { PendingList } from '@/modules/approvals/ui/pending-list';
import { requireUser } from '@/modules/auth/current-user';
import { env } from '@/modules/config/env';

export const metadata = { title: 'Pending actions' };

async function Requests({ email, chatUrl }: { email: string; chatUrl?: string }) {
  const items = await listMyApprovals(email);
  const pending = items.filter((a) => a.status === 'pending');
  return (
    <div className="appear space-y-10">
      <Section title={<>Waiting for you {pending.length ? <span className="text-muted-foreground tabular font-normal">· {pending.length}</span> : null}</>}
        description="Review each one. Nothing runs until you confirm it.">
        <PendingList items={pending} chatUrl={chatUrl} />
      </Section>
      <Section title="History" description="Everything the assistant prepared for you, and what happened to it.">
        <RequestsTable items={items.filter((a) => a.status !== 'pending')} emptyText="No earlier requests yet." />
      </Section>
    </div>
  );
}

export default async function ActionsPage() {
  const user = await requireUser('/actions');
  const chatUrl = env().LIBRECHAT_URL;
  return (
    <div className="space-y-8">
      <PageHeader
        title="Pending actions"
        description="The assistant never changes anything by itself. It prepares a change, and it waits here until you confirm it."
        actions={chatUrl ? <Button asChild variant="outline" size="sm"><a href={chatUrl}><MessageSquare /> Open chat</a></Button> : null}
      />
      <Suspense fallback={<RequestsSkeleton />}>
        <Requests email={user.email} chatUrl={chatUrl} />
      </Suspense>
    </div>
  );
}
