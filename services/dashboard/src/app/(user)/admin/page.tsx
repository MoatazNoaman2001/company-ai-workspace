import { ArrowRight, CircleCheck, ClipboardList, KeyRound, Users, Wrench } from 'lucide-react';
import Link from 'next/link';
import { Suspense } from 'react';
import { PageHeader } from '@/components/app/page-header';
import { ChartSkeleton } from '@/components/app/skeletons';
import { StatCard, StatCardSkeleton, StatGrid } from '@/components/app/stat-card';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { getHealth, getOverview } from '@/modules/admin/api';
import { AttentionList, attentionItems } from '@/modules/admin/ui/attention-list';
import { HealthList } from '@/modules/admin/ui/health-list';
import { ToolCallsChart } from '@/modules/admin/ui/tool-calls-chart';
import { requireAdmin } from '@/modules/auth/current-user';
import { timeAgo } from '@/lib/format';

export const metadata = { title: 'Admin overview' };

async function Overview({ admin }: { admin: string }) {
  const [o, h] = await Promise.all([getOverview(admin), getHealth(admin)]);
  const a = o.approvals30d;
  const decided = (a.executed ?? 0) + (a.failed ?? 0) + (a.rejected ?? 0);
  const calls = o.toolCalls7d.reduce((s, r) => s + r.count, 0);
  const vault = Object.values(o.vaultConnections).reduce((s, n) => s + n, 0);
  return (
    <div className="appear space-y-6">
      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <AttentionList items={attentionItems(o, h)} />
          <StatGrid cols={2}>
            <StatCard label="Waiting for confirmation" icon={ClipboardList} tone={a.pending ? 'warning' : undefined} value={a.pending ?? 0}
              hint={<Link className="hover:underline" href="/admin/approvals?status=pending">see the list</Link>} />
            <StatCard label="Actions done (30 days)" icon={CircleCheck} tone="success" value={a.executed ?? 0}
              hint={decided ? `${Math.round(((a.executed ?? 0) / decided) * 100)}% of decided · ${a.rejected ?? 0} rejected · ${a.failed ?? 0} failed` : 'none decided yet'} />
            <StatCard label="Tool calls (7 days)" icon={Wrench} value={calls.toLocaleString('en-US')} hint={`${o.activeUsers7d} active ${o.activeUsers7d === 1 ? 'user' : 'users'}`} />
            <StatCard label="Vault connections" icon={KeyRound} value={vault}
              hint={<Link className="hover:underline" href="/admin/connections">{Object.entries(o.vaultConnections).map(([c, n]) => `${c}: ${n}`).join(' · ') || 'none yet'}</Link>} />
          </StatGrid>
        </div>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Services</CardTitle>
            <CardDescription>Checked {timeAgo(h.checkedAt)} from inside the network.</CardDescription>
            <CardAction><Button asChild variant="ghost" size="sm"><Link href="/admin/health">Details <ArrowRight /></Link></Button></CardAction>
          </CardHeader>
          <CardContent><HealthList report={h} /></CardContent>
        </Card>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Tool calls per day</CardTitle>
            <CardDescription>What the assistant did in connected systems over the last 7 days.</CardDescription>
          </CardHeader>
          <CardContent><ToolCallsChart byDay={o.toolCallsByDay7d} /></CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">By connector</CardTitle>
            <CardDescription>Last 7 days, with average response time.</CardDescription>
          </CardHeader>
          <CardContent>
            {o.toolCalls7d.length ? (
              <ul className="divide-y text-sm">
                {o.toolCalls7d.map((r) => (
                  <li key={`${r.connector}|${r.outcome}`} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <span className="font-medium">{r.connector}</span>
                      <span className={r.outcome === 'ok' ? 'text-muted-foreground ml-2 text-xs' : 'text-destructive ml-2 text-xs'}>{r.outcome}</span>
                    </span>
                    <span className="tabular text-muted-foreground text-xs">{r.count} · {r.avgMs ?? '—'} ms</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-muted-foreground text-sm">No tool calls in the last 7 days.</p>}
            <Button asChild variant="link" className="mt-2 h-auto px-0"><Link href="/admin/audit?kind=tool_call">Open in the audit log <ArrowRight /></Link></Button>
          </CardContent>
        </Card>
      </div>
      <p className="text-muted-foreground flex items-center gap-2 text-xs"><Users className="size-3.5" /> Spend per user and model is on the Spend page.</p>
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div className="space-y-6" aria-busy>
      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card><CardHeader className="space-y-2"><Skeleton className="h-5 w-36" /><Skeleton className="h-3 w-28" /></CardHeader><CardContent className="flex gap-3"><Skeleton className="size-8 rounded-lg" /><div className="flex-1 space-y-1.5"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-3 w-3/4" /></div></CardContent></Card>
          <div className="grid gap-3 sm:grid-cols-2">{Array.from({ length: 4 }, (_, i) => <StatCardSkeleton key={i} />)}</div>
        </div>
        <Card><CardHeader className="space-y-2"><Skeleton className="h-5 w-24" /><Skeleton className="h-3 w-40" /></CardHeader><CardContent className="space-y-4">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-4 w-full" />)}</CardContent></Card>
      </div>
      <ChartSkeleton height={200} />
    </div>
  );
}

export default async function AdminOverviewPage() {
  const admin = await requireAdmin('/admin');
  return (
    <div className="space-y-8">
      <PageHeader title="Overview" description="What needs attention, what the assistant did, and whether every service is up." />
      <Suspense fallback={<OverviewSkeleton />}>
        <Overview admin={admin.email} />
      </Suspense>
    </div>
  );
}
