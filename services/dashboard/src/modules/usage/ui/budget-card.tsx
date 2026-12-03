import { Wallet } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { dateOnly, usd } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { UsageReport } from '../../governance/types';

/** FR-04: how much of this month's budget is left, and when it refills. */
export function BudgetCard({ budget }: { budget: UsageReport['budget'] }) {
  if (!budget) {
    return (
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Wallet className="text-muted-foreground size-4" /> Monthly budget</CardTitle></CardHeader>
        <CardContent className="text-muted-foreground text-sm">Your budget starts with your first message in the chat.</CardContent>
      </Card>
    );
  }
  const cap = budget.refillUsd ?? budget.usd;
  const left = cap ? Math.min(1, budget.usd / cap) : 0;
  const low = left < 0.2;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><Wallet className="text-muted-foreground size-4" /> Monthly budget</CardTitle>
        <CardDescription>
          {budget.refillUsd !== null
            ? <>Refills to {usd(budget.refillUsd)}{budget.nextRefill ? <> after {dateOnly(budget.nextRefill)}</> : null}.</>
            : 'No automatic refill.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="flex items-baseline justify-between">
          <span className={cn('tabular text-2xl font-semibold', low && 'text-warning')}>{usd(budget.usd)}</span>
          <span className="text-muted-foreground tabular text-sm">{Math.round(left * 100)}% left</span>
        </div>
        <Progress value={left * 100} className={cn('h-2 [&>[data-slot=progress-indicator]]:bg-[var(--chart-1)]', low && '[&>[data-slot=progress-indicator]]:bg-warning')} aria-label="Budget left" />
        <p className="text-muted-foreground text-xs">
          {low ? 'Running low: when it reaches zero the chat pauses until the refill.' : `${usd(Math.max(0, cap - budget.usd))} used of ${usd(cap)} this period.`}
        </p>
      </CardContent>
    </Card>
  );
}
