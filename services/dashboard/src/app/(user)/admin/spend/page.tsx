import { Coins, MessagesSquare, TextCursorInput, Users } from 'lucide-react';
import { Suspense } from 'react';
import { PageHeader, Section } from '@/components/app/page-header';
import { StatCard, StatGrid } from '@/components/app/stat-card';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { requireAdmin } from '@/modules/auth/current-user';
import { getSpend, parsePeriod } from '@/modules/usage/api';
import { BreakdownTable } from '@/modules/usage/ui/breakdown-table';
import { CostChart } from '@/modules/usage/ui/cost-chart';
import { CostNote } from '@/modules/usage/ui/cost-note';
import { PeriodPicker } from '@/modules/usage/ui/period-picker';
import { UsageSkeleton } from '@/modules/usage/ui/usage-skeleton';
import { compact, usd } from '@/lib/format';

export const metadata = { title: 'Spend' };

async function Spend({ admin, days }: { admin: string; days: number }) {
  const r = await getSpend(admin, days);
  const users = r.byUser ?? [];
  return (
    <div className="appear space-y-6">
      <StatGrid>
        <StatCard label="Estimated cost" icon={Coins} value={usd(r.usd)} hint={`last ${days} days, list price`} />
        <StatCard label="Replies" icon={MessagesSquare} value={r.replies.toLocaleString('en-US')} hint={r.replies ? `${usd(r.usd / r.replies)} per reply` : undefined} />
        <StatCard label="Tokens" icon={TextCursorInput} value={compact(r.promptTokens + r.completionTokens)} hint={`${compact(r.promptTokens)} in · ${compact(r.completionTokens)} out`} />
        <StatCard label="Active users" icon={Users} value={users.length} hint={users[0] ? `top: ${users[0].key}` : undefined} />
      </StatGrid>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Estimated cost per day, everyone</CardTitle>
          <CardDescription>Hover a day for its replies and tokens.</CardDescription>
        </CardHeader>
        <CardContent><CostChart days={days} byDay={r.byDay} /></CardContent>
      </Card>
      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="By user" description="Who uses the assistant, and how much."><BreakdownTable rows={users} label="User" empty="Nobody used the assistant in this period." /></Section>
        <Section title="By model" description="Where the cost goes."><BreakdownTable rows={r.byModel} label="Model" empty="No model use in this period." /></Section>
      </div>
      <CostNote syncedAt={r.syncedAt} />
    </div>
  );
}

export default async function SpendPage({ searchParams }: PageProps<'/admin/spend'>) {
  const admin = await requireAdmin('/admin/spend');
  const days = parsePeriod((await searchParams).days);
  return (
    <div className="space-y-8">
      <PageHeader title="Spend" description="Model use across the company (FR-04), from LibreChat's own token accounting." actions={<PeriodPicker days={days} />} />
      <Suspense fallback={<UsageSkeleton side={false} />}>
        <Spend admin={admin.email} days={days} />
      </Suspense>
    </div>
  );
}
