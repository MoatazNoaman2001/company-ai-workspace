import { requireAdmin } from '@/modules/auth/current-user';
import { getSpend, parsePeriod } from '@/modules/usage/api';
import { BreakdownTable } from '@/modules/usage/ui/BreakdownTable';
import { CostNote } from '@/modules/usage/ui/CostNote';
import { DailyBars } from '@/modules/usage/ui/DailyBars';
import { PeriodPicker } from '@/modules/usage/ui/PeriodPicker';
import { compact, usd } from '@/shared/format';
import { PageHeader } from '@/shared/ui/PageHeader';
import { Stat } from '@/shared/ui/Stat';

export const metadata = { title: 'Spend' };

export default async function SpendPage({ searchParams }: PageProps<'/admin/spend'>) {
  const admin = await requireAdmin('/admin/spend');
  const days = parsePeriod((await searchParams).days);
  const r = await getSpend(admin.email, days);
  return (
    <>
      <PageHeader title="Spend" intro="Model use for everyone (FR-04), from LibreChat's own token accounting.">
        <PeriodPicker days={days} path="/admin/spend" />
      </PageHeader>
      <div className="stats">
        <Stat label="Estimated cost" value={usd(r.usd)} hint={`last ${days} days, list price`} />
        <Stat label="Replies" value={r.replies} />
        <Stat label="Tokens" value={compact(r.promptTokens + r.completionTokens)} hint={`${compact(r.promptTokens)} prompt · ${compact(r.completionTokens)} answer`} />
        <Stat label="Active users" value={r.byUser?.length ?? 0} />
      </div>
      <section>
        <h2>Estimated cost per day</h2>
        <DailyBars report={r} />
      </section>
      <section>
        <h2>By user</h2>
        <BreakdownTable rows={r.byUser ?? []} label="User" />
      </section>
      <section>
        <h2>By model</h2>
        <BreakdownTable rows={r.byModel} label="Model" />
      </section>
      <CostNote syncedAt={r.syncedAt} />
    </>
  );
}
