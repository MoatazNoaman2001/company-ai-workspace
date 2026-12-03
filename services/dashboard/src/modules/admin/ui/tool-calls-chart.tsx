'use client';

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import { shortDay } from '@/lib/format';
import { periodDays } from '../../usage/period';

// Two series with a legend: "ok" in the accent, "not ok" in the danger tone (a status, so it is labelled).
const config = {
  ok: { label: 'Answered', color: 'var(--chart-1)' },
  failed: { label: 'Not ok (refused, not found, error)', color: 'var(--chart-2)' },
} satisfies ChartConfig;

/** Tool calls per day over the last 7 days, stacked: answered vs not ok. */
export function ToolCallsChart({ byDay }: { byDay: { day: string; ok: number; failed: number }[] }) {
  const map = new Map(byDay.map((d) => [d.day, d]));
  const data = periodDays(7).map((day) => map.get(day) ?? { day, ok: 0, failed: 0 });
  return (
    <ChartContainer config={config} className="aspect-auto h-56 w-full">
      <BarChart data={data} margin={{ left: 0, right: 4, top: 8 }} barCategoryGap={10}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} tickFormatter={shortDay} />
        <YAxis tickLine={false} axisLine={false} width={32} allowDecimals={false} />
        <ChartTooltip cursor={{ fill: 'var(--muted)', opacity: 0.6 }} content={<ChartTooltipContent labelFormatter={(v) => shortDay(String(v))} />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar dataKey="ok" stackId="a" fill="var(--color-ok)" radius={[0, 0, 0, 0]} maxBarSize={40} />
        <Bar dataKey="failed" stackId="a" fill="var(--color-failed)" radius={[4, 4, 0, 0]} maxBarSize={40} />
      </BarChart>
    </ChartContainer>
  );
}
