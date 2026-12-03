import { Ban, Bot, CircleCheck, CircleDashed, CircleX, History, UserCheck, type LucideIcon } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { dateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { Approval } from '../../governance/types';

interface Step { icon: LucideIcon; title: string; detail?: string; at?: string | null; tone: 'done' | 'bad' | 'muted' | 'next' }

/** What happened to the request, step by step, from the governance record. */
function steps(a: Approval): Step[] {
  const out: Step[] = [{ icon: Bot, title: 'Prepared by the assistant', detail: `for ${a.requester}`, at: a.createdAt, tone: 'done' }];
  const by = a.decidedBy ? `by ${a.decidedBy}` : undefined;
  switch (a.status) {
    case 'pending':
      out.push({ icon: UserCheck, title: 'Waiting for confirmation', detail: `until ${dateTime(a.expiresAt)}`, tone: 'next' });
      break;
    case 'approved':
    case 'executing':
      out.push({ icon: UserCheck, title: 'Confirmed', detail: by, at: a.decidedAt, tone: 'done' });
      out.push({ icon: CircleDashed, title: 'Running in the target system', tone: 'next' });
      break;
    case 'executed': {
      const q = typeof a.result?.quotation === 'string' ? a.result.quotation : undefined;
      out.push({ icon: UserCheck, title: 'Confirmed', detail: by, at: a.decidedAt, tone: 'done' });
      out.push({ icon: CircleCheck, title: q ? `Created ${q} in ERPNext` : 'Done', detail: q ? 'as a Draft, under the requester’s account' : undefined, at: a.executedAt, tone: 'done' });
      break;
    }
    case 'failed':
      out.push({ icon: UserCheck, title: 'Confirmed', detail: by, at: a.decidedAt, tone: 'done' });
      out.push({ icon: CircleX, title: 'Failed', detail: a.error ?? undefined, at: a.executedAt, tone: 'bad' });
      break;
    case 'rejected':
      out.push({ icon: Ban, title: 'Rejected', detail: [by, a.reason ? `“${a.reason}”` : ''].filter(Boolean).join(' · '), at: a.decidedAt, tone: 'muted' });
      break;
    case 'expired':
      out.push({ icon: CircleDashed, title: 'Expired', detail: 'Not confirmed in time; nothing was changed.', at: a.expiresAt, tone: 'muted' });
      break;
    case 'stale':
      out.push({ icon: History, title: 'Out of date', detail: 'A price or the customer changed before confirmation; nothing was changed.', at: a.decidedAt, tone: 'muted' });
      break;
  }
  return out;
}

const DOT: Record<Step['tone'], string> = {
  done: 'bg-success-soft text-success',
  bad: 'bg-danger-soft text-destructive',
  muted: 'bg-muted text-muted-foreground',
  next: 'bg-warning-soft text-warning ring-warning/30 ring-2',
};

export function RequestTimeline({ a }: { a: Approval }) {
  const list = steps(a);
  return (
    <Card>
      <CardHeader><CardTitle className="text-sm">Timeline</CardTitle></CardHeader>
      <CardContent>
        <ol className="relative space-y-5">
          {list.map((s, i) => (
            <li key={i} className="relative flex gap-3">
              {i < list.length - 1 ? <span className="bg-border absolute top-8 bottom-[-1.25rem] left-[0.9375rem] w-px" aria-hidden /> : null}
              <span className={cn('relative z-[1] flex size-8 shrink-0 items-center justify-center rounded-full', DOT[s.tone])}>
                <s.icon className="size-4" aria-hidden />
              </span>
              <div className="min-w-0 pt-1 text-sm">
                <div className="font-medium">{s.title}</div>
                {s.detail ? <div className="text-muted-foreground text-xs break-words">{s.detail}</div> : null}
                {s.at ? <time className="text-muted-foreground tabular text-xs" dateTime={s.at}>{dateTime(s.at)}</time> : null}
              </div>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}
