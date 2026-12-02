import { requireUser } from '@/modules/auth/current-user';
import { safeReturnPath } from '@/modules/auth/session';
import { listConnections } from '@/modules/connections/api';
import { CONNECT_RESULT, resultCode } from '@/modules/connections/messages';
import { ConnectionCard } from '@/modules/connections/ui/ConnectionCard';
import { Notice } from '@/shared/ui/Notice';
import { PageHeader } from '@/shared/ui/PageHeader';

export const metadata = { title: 'My connections' };

export default async function ConnectionsPage({ searchParams }: PageProps<'/connections'>) {
  const user = await requireUser('/connections');
  const q = await searchParams;
  const items = await listConnections(user.email);
  const result = typeof q.result === 'string' ? CONNECT_RESULT[resultCode(q.result)] : undefined;
  const next = typeof q.next === 'string' ? safeReturnPath(q.next, '/connections') : undefined;
  return (
    <>
      <PageHeader title="My connections" intro="Accounts the approvals service may use to run the actions you confirm. Stored encrypted; you can disconnect at any time." />
      {result ? <Notice tone={result.tone}>{result.text}</Notice> : null}
      {next ? <Notice>Connect your account, and you will go back to the action you were confirming.</Notice> : null}
      <div className="cards">
        {items.map((c) => <ConnectionCard key={c.connector} c={c} next={next} />)}
      </div>
    </>
  );
}
