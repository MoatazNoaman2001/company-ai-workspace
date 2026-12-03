'use client';

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { ChartContainer, ChartTooltip, type ChartConfig } from '@/components/ui/chart';
import { compact, plural, shortDay, usd } from '@/lib/format';
import type { UsageTotals } from '../../governance/types';
import { periodDays } from '../period';

const config = { usd: { label: 'Estimated cost', color: 'var(--chart-1)' } } satisfies ChartConfig;

interface Point extends UsageTotals { day: string }

function Tip({ active, payload }: { active?: boolean; payload?: { payload: Point }[] }) {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  return (
    <div className="bg-popover text-popover-foreground grid min-w-44 gap-1.5 rounded-lg border px-3 py-2 text-xs shadow-lg">
      <div className="font-medium">{new Date(`${p.day}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })}</div>
      {p.replies || p.usd ? (
        <dl className="tabular grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5">
          <dt className="text-muted-foreground">Est. cost</dt><dd className="text-right font-medium">{usd(p.usd)}</dd>
          <dt className="text-muted-foreground">Replies</dt><dd className="text-right">{p.replies}</dd>
          <dt className="text-muted-foreground">Tokens</dt><dd className="text-right">{compact(p.promptTokens + p.completionTokens)}</dd>
        </dl>
      ) : <div className="text-muted-foreground">No use</div>}
    </div>
  );
}

/**
 * Estimated cost per Cairo day. One series, one hue, no legend (the card title names it). Every day of the
 * period has a slot, so quiet days read as zero rather than missing.
 */
export function CostChart({ days, byDay }: { days: number; byDay: Point[] }) {
  const map = new Map(byDay.map((d) => [d.day, d]));
  const data: Point[] = periodDays(days).map((day) => map.get(day) ?? { day, usd: 0, credits: 0, replies: 0, promptTokens: 0, completionTokens: 0 });
  const busiest = byDay.reduce<Point | null>((m, d) => (!m || d.usd > m.usd ? d : m), null);
  return (
    <div className="space-y-2">
      <ChartContainer config={config} className="aspect-auto h-60 w-full">
        <BarChart data={data} margin={{ left: 4, right: 4, top: 8 }} barCategoryGap={days > 30 ? 1 : 3}>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} minTickGap={28} tickFormatter={shortDay} />
          <YAxis tickLine={false} axisLine={false} width={56} tickFormatter={(v: number) => usd(v)} />
          <ChartTooltip cursor={{ fill: 'var(--muted)', opacity: 0.6 }} content={<Tip />} />
          <Bar dataKey="usd" fill="var(--color-usd)" radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ChartContainer>
      <p className="text-muted-foreground text-xs">
        {busiest ? <>Busiest day: <span className="text-foreground font-medium">{shortDay(busiest.day)}</span>, {usd(busiest.usd)} across {plural(busiest.replies, 'reply', 'replies')}.</> : 'No use in this period.'}
      </p>
    </div>
  );
}
