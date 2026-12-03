import { CircleCheck, CircleX, Database, MessagesSquare, Plug, Server } from 'lucide-react';
import { Suspense } from 'react';
import { PageHeader } from '@/components/app/page-header';
import { CardsSkeleton } from '@/components/app/skeletons';
import { ToneBadge } from '@/components/app/status-badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getHealth } from '@/modules/admin/api';
import { RecheckButton } from '@/modules/admin/ui/recheck-button';
import { requireAdmin } from '@/modules/auth/current-user';
import { dateTime } from '@/lib/format';
import { cn } from '@/lib/utils';

export const metadata = { title: 'Health' };

const ICON: Record<string, typeof Server> = {
  'governance-db': Database, librechat: MessagesSquare, 'mcp-google': Plug, 'mcp-erpnext': Plug, erpnext: Server,
};

async function Checks({ admin }: { admin: string }) {
  const r = await getHealth(admin);
  const down = r.checks.filter((c) => !c.ok).length;
  return (
    <div className="appear space-y-4">
      <p className={cn('flex items-center gap-2 text-sm font-medium', down ? 'text-destructive' : 'text-success')}>
        {down ? <CircleX className="size-4" /> : <CircleCheck className="size-4" />}
        {down ? `${down} of ${r.checks.length} services are down` : `All ${r.checks.length} services are up`}
        <span className="text-muted-foreground font-normal">· checked {dateTime(r.checkedAt)}</span>
      </p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {r.checks.map((c) => {
          const Icon = ICON[c.name] ?? Server;
          return (
            <Card key={c.name} className={cn(!c.ok && 'border-destructive/40')}>
              <CardHeader className="flex flex-row items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className={cn('flex size-9 items-center justify-center rounded-lg', c.ok ? 'bg-muted' : 'bg-danger-soft text-destructive')}><Icon className="size-4" /></div>
                  <div>
                    <CardTitle className="text-sm">{c.role}</CardTitle>
                    <CardDescription className="font-mono text-xs">{c.name}</CardDescription>
                  </div>
                </div>
                <ToneBadge tone={c.ok ? 'ok' : 'bad'}>{c.ok ? 'Up' : 'Down'}</ToneBadge>
              </CardHeader>
              <CardContent className="flex items-baseline justify-between text-sm">
                <span className="text-muted-foreground">{c.detail}</span>
                <span className={cn('tabular font-medium', c.ms > 1000 && 'text-warning')}>{c.ms} ms</span>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

export default async function HealthPage() {
  const admin = await requireAdmin('/admin/health');
  return (
    <div className="space-y-8">
      <PageHeader title="Health" description="Every service, checked live by governance-api from inside the server network." actions={<RecheckButton />} />
      <Suspense fallback={<CardsSkeleton count={4} />}>
        <Checks admin={admin.email} />
      </Suspense>
    </div>
  );
}
