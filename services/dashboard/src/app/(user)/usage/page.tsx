import { requireUser } from '@/modules/auth/current-user';
import { getMyUsage, parsePeriod } from '@/modules/usage/api';
import { BreakdownTable } from '@/modules/usage/ui/BreakdownTable';
import { CostNote } from '@/modules/usage/ui/CostNote';
import { DailyBars } from '@/modules/usage/ui/DailyBars';
import { PeriodPicker } from '@/modules/usage/ui/PeriodPicker';
import { compact, dateTime, usd } from '@/shared/format';
import { PageHeader } from '@/shared/ui/PageHeader';
import { Stat } from '@/shared/ui/Stat';

export const metadata = { title: 'My usage' };

export default async function MyUsagePage({ searchParams }: PageProps<'/usage'>) {
  const user = await requireUser('/usage');
  const days = parsePeriod((await searchParams).days);
  const r = await getMyUsage(user.email, days);
  const b = r.budget;
  return (
    <>
      <PageHeader title="My usage" intro="How much you used the assistant, by model and by day.">
        <PeriodPicker days={days} path="/usage" />
      </PageHeader>
      <div className="stats">
        <Stat label="Replies" value={r.replies} hint={`last ${days} days`} />
        <Stat label="Tokens" value={compact(r.promptTokens + r.completionTokens)} hint={`${compact(r.promptTokens)} prompt · ${compact(r.completionTokens)} answer`} />
        <Stat label="Estimated cost" value={usd(r.usd)} hint="at list price" />
        <Stat
          label="Budget left"
          value={b ? usd(b.usd) : '—'}
          hint={b ? (b.refillUsd !== null ? `refills to ${usd(b.refillUsd)}${b.nextRefill ? ` after ${dateTime(b.nextRefill)}` : ''}` : 'no automatic refill') : 'starts with your first message'}
        />
      </div>
      <section>
        <h2>Estimated cost per day</h2>
        <DailyBars report={r} />
      </section>
      <section>
        <h2>By model</h2>
        <BreakdownTable rows={r.byModel} label="Model" />
      </section>
      <CostNote syncedAt={r.syncedAt} />
    </>
  );
}
