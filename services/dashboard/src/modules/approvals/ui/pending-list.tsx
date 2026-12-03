import { ChevronRight, FileText, Inbox, MessageSquare } from 'lucide-react';
import Link from 'next/link';
import { Countdown } from '@/components/app/countdown';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { money, timeAgo } from '@/lib/format';
import type { Approval } from '../../governance/types';
import { linesSummary, titleOf, totalOf } from '../quotation';
import { actionLabel } from '../status';

/** Requests waiting for the user, oldest deadline first: what to review, how much, and how long is left. */
export function PendingList({ items, chatUrl }: { items: Approval[]; chatUrl?: string }) {
  if (!items.length) {
    return (
      <Empty className="bg-card border">
        <EmptyHeader>
          <EmptyMedia variant="icon"><Inbox /></EmptyMedia>
          <EmptyTitle>You&apos;re all caught up</EmptyTitle>
          <EmptyDescription>
            When the assistant prepares a change for you, like a quotation, it waits here until you confirm it. Nothing changes without you.
          </EmptyDescription>
        </EmptyHeader>
        {chatUrl ? (
          <EmptyContent>
            <Button asChild variant="outline" size="sm"><a href={chatUrl}><MessageSquare /> Ask the assistant</a></Button>
          </EmptyContent>
        ) : null}
      </Empty>
    );
  }
  const sorted = [...items].sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
  return (
    <ul className="space-y-2">
      {sorted.map((a) => {
        const total = totalOf(a);
        return (
          <li key={a.id}>
            <Card className="hover:border-foreground/20 group py-0 transition-colors">
              <Link href={`/actions/${a.id}`} className="flex items-center gap-4 p-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 rounded-xl">
                <div className="bg-warning-soft text-warning flex size-10 shrink-0 items-center justify-center rounded-lg">
                  <FileText className="size-5" aria-hidden />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{titleOf(a)}</div>
                  <div className="text-muted-foreground truncate text-sm">
                    {actionLabel(a.connector, a.action)}
                    {linesSummary(a) ? <> · {linesSummary(a)}</> : null}
                    {' · '}prepared {timeAgo(a.createdAt)}
                  </div>
                </div>
                <div className="hidden shrink-0 text-right sm:block">
                  {total !== null ? <div className="tabular font-semibold">{money(total)}</div> : null}
                  <Countdown iso={a.expiresAt} className="text-muted-foreground text-xs" />
                </div>
                <ChevronRight className="text-muted-foreground size-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden />
              </Link>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
