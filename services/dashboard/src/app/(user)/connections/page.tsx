import { ArrowLeftRight, ShieldCheck } from 'lucide-react';
import { Suspense } from 'react';
import { PageHeader } from '@/components/app/page-header';
import { CardsSkeleton } from '@/components/app/skeletons';
import { UrlToast } from '@/components/app/url-toast';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { requireUser } from '@/modules/auth/current-user';
import { safeReturnPath } from '@/modules/auth/session';
import { listConnections } from '@/modules/connections/api';
import { CONNECT_RESULT, resultCode } from '@/modules/connections/messages';
import { ConnectionCard } from '@/modules/connections/ui/connection-card';

export const metadata = { title: 'Connections' };

async function Cards({ email, next }: { email: string; next?: string }) {
  const items = await listConnections(email);
  return (
    <div className="appear grid gap-4 md:grid-cols-2">
      {items.map((c) => <ConnectionCard key={c.connector} c={c} next={next} userEmail={email} />)}
    </div>
  );
}

export default async function ConnectionsPage({ searchParams }: PageProps<'/connections'>) {
  const user = await requireUser('/connections');
  const q = await searchParams;
  const result = typeof q.result === 'string' ? CONNECT_RESULT[resultCode(q.result)] : undefined;
  const next = typeof q.next === 'string' ? safeReturnPath(q.next, '/connections') : undefined;
  return (
    <div className="space-y-8">
      <PageHeader
        title="Connections"
        description="Accounts the approvals service may use to run the actions you confirm. Stored encrypted, used only after you confirm, and you can disconnect at any time."
      />
      {result ? <UrlToast tone={result.tone} title={result.title} description={result.text} /> : null}
      {next ? (
        <Alert className="border-info/30 bg-info-soft/50">
          <ArrowLeftRight className="text-info" />
          <AlertTitle>Connect, then you go straight back</AlertTitle>
          <AlertDescription>After you allow access, you return to the request you were confirming.</AlertDescription>
        </Alert>
      ) : null}
      <Suspense fallback={<CardsSkeleton count={2} />}>
        <Cards email={user.email} next={next} />
      </Suspense>
      <p className="text-muted-foreground flex items-start gap-2 text-xs">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
        Tokens are encrypted with AES-256-GCM on the server, never shown, never sent to the AI, and deleted the moment you disconnect.
      </p>
    </div>
  );
}
