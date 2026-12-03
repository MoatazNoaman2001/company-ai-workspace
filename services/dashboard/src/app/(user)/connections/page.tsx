import { ArrowLeftRight, ShieldCheck } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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

const STEPS = [
  { t: 'You connect once', d: 'You sign in to ERPNext yourself and allow access. We never see your password.' },
  { t: 'It waits, encrypted', d: 'The sign-in is stored encrypted on the server. The assistant and its tools never get it.' },
  { t: 'Used only after you confirm', d: 'When you confirm a request, it runs as you, with your ERPNext permissions, and is recorded in the audit log.' },
  { t: 'Gone when you disconnect', d: 'Disconnecting deletes it here and revokes it in ERPNext at once.' },
];

function HowItWorks() {
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">How it works</CardTitle></CardHeader>
      <CardContent>
        <ol className="space-y-4">
          {STEPS.map((s, i) => (
            <li key={s.t} className="flex gap-3">
              <span className="bg-muted text-muted-foreground tabular flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium">{i + 1}</span>
              <div className="space-y-0.5 text-sm"><div className="font-medium">{s.t}</div><p className="text-muted-foreground">{s.d}</p></div>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

async function Cards({ email, next }: { email: string; next?: string }) {
  const items = await listConnections(email);
  return (
    <div className="appear grid items-start gap-6 lg:grid-cols-3">
      <div className="grid gap-4 lg:col-span-2">
        {items.map((c) => <ConnectionCard key={c.connector} c={c} next={next} userEmail={email} />)}
      </div>
      <HowItWorks />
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
