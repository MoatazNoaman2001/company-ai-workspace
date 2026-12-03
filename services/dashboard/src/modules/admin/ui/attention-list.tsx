import { CircleAlert, CircleCheck, ChevronRight, Clock3, ServerCrash, TriangleAlert, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { plural } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { HealthReport, Overview } from '../../governance/types';

interface Item { icon: LucideIcon; tone: 'danger' | 'warning'; title: string; detail: string; href: string }

/** Turns the numbers into a short to-do list: what an Admin should look at now, most urgent first. */
export function attentionItems(o: Overview, h: HealthReport): Item[] {
  const items: Item[] = [];
  const down = h.checks.filter((c) => !c.ok);
  if (down.length) {
    items.push({ icon: ServerCrash, tone: 'danger', title: `${plural(down.length, 'service')} down`, detail: down.map((d) => `${d.name}: ${d.detail}`).join(' · '), href: '/admin/health' });
  }
  const failed = o.approvals30d.failed ?? 0;
  if (failed) items.push({ icon: CircleAlert, tone: 'danger', title: `${plural(failed, 'confirmed action')} failed`, detail: 'People confirmed them but the target system refused. Check the reason on each.', href: '/admin/approvals?status=failed' });
  if (o.pendingExpiringSoon) items.push({ icon: Clock3, tone: 'warning', title: `${plural(o.pendingExpiringSoon, 'request')} expire within 6 hours`, detail: 'Still waiting for confirmation; they will expire and need preparing again.', href: '/admin/approvals?status=pending' });
  const calls = o.toolCalls7d.reduce((s, r) => s + r.count, 0);
  const errors = o.toolCalls7d.filter((r) => r.outcome !== 'ok').reduce((s, r) => s + r.count, 0);
  if (calls >= 10 && errors / calls > 0.25) {
    items.push({ icon: TriangleAlert, tone: 'warning', title: `${Math.round((errors / calls) * 100)}% of tool calls were not ok`, detail: 'Mostly permission refusals or wrong names in questions. The audit log has each reason.', href: '/admin/audit?kind=tool_call' });
  }
  return items;
}

export function AttentionList({ items }: { items: Item[] }) {
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle className="text-base">Needs attention</CardTitle>
        <CardDescription>{items.length ? 'Most urgent first.' : 'Nothing needs you right now.'}</CardDescription>
      </CardHeader>
      <CardContent>
        {items.length ? (
          <ul className="divide-y">
            {items.map((i) => (
              <li key={i.title}>
                <Link href={i.href} className="group hover:bg-muted/50 -mx-2 flex items-start gap-3 rounded-lg px-2 py-3">
                  <span className={cn('mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg', i.tone === 'danger' ? 'bg-danger-soft text-destructive' : 'bg-warning-soft text-warning')}>
                    <i.icon className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{i.title}</span>
                    <span className="text-muted-foreground block text-xs">{i.detail}</span>
                  </span>
                  <ChevronRight className="text-muted-foreground mt-2 size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="text-muted-foreground flex items-center gap-3 py-2 text-sm">
            <span className="bg-success-soft text-success flex size-8 items-center justify-center rounded-lg"><CircleCheck className="size-4" /></span>
            All services are up, no failed actions, nothing about to expire.
          </div>
        )}
      </CardContent>
    </Card>
  );
}
