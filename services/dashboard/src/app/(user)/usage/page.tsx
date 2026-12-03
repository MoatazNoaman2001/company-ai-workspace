import { Coins, MessagesSquare, Sigma, TextCursorInput } from 'lucide-react';
import { Suspense } from 'react';
import { PageHeader, Section } from '@/components/app/page-header';
import { StatCard, StatGrid } from '@/components/app/stat-card';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { requireUser } from '@/modules/auth/current-user';
import { getMyUsage, parsePeriod } from '@/modules/usage/api';
import { BreakdownTable } from '@/modules/usage/ui/breakdown-table';
import { BudgetCard } from '@/modules/usage/ui/budget-card';
import { CostChart } from '@/modules/usage/ui/cost-chart';
import { CostNote } from '@/modules/usage/ui/cost-note';
import { PeriodPicker } from '@/modules/usage/ui/period-picker';
import { UsageSkeleton } from '@/modules/usage/ui/usage-skeleton';
import { compact, usd } from '@/lib/format';

export const metadata = { title: 'My usage' };

async function Usage({ email, days }: { email: string; days: number }) {
  const r = await getMyUsage(email, days);
  const tokens = r.promptTokens + r.completionTokens;
  const top = r.byModel[0];
  return (
    <div className="appear space-y-6">
      <StatGrid>
        <StatCard label="Replies" icon={MessagesSquare} value={r.replies.toLocaleString('en-US')} hint={`in the last ${days} days`} />
        <StatCard label="Tokens" icon={TextCursorInput} value={compact(tokens)} hint={`${compact(r.promptTokens)} in · ${compact(r.completionTokens)} out`} />
        <StatCard label="Estimated cost" icon={Coins} value={usd(r.usd)} hint="at list price" />
        <StatCard label="Per reply" icon={Sigma} value={r.replies ? usd(r.usd / r.replies) : '—'} hint={top ? `most spent on ${top.key}` : 'no replies yet'} />
      </StatGrid>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Estimated cost per day</CardTitle>
            <CardDescription>Hover a day for its replies and tokens.</CardDescription>
          </CardHeader>
          <CardContent><CostChart days={days} byDay={r.byDay} /></CardContent>
        </Card>
        <BudgetCard budget={r.budget} />
      </div>
      <Section title="By model" description="Which models answered you, and what each one cost.">
        <BreakdownTable rows={r.byModel} label="Model" empty="No model use in this period." />
      </Section>
      <CostNote syncedAt={r.syncedAt} />
    </div>
  );
}

export default async function MyUsagePage({ searchParams }: PageProps<'/usage'>) {
  const user = await requireUser('/usage');
  const days = parsePeriod((await searchParams).days);
  return (
    <div className="space-y-8">
      <PageHeader title="My usage" description="How much you used the assistant, by day and by model, and what is left of your monthly budget." actions={<PeriodPicker days={days} />} />
      <Suspense fallback={<UsageSkeleton />}>
        <Usage email={user.email} days={days} />
      </Suspense>
    </div>
  );
}
