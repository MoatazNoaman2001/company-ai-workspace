import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { STATUS, type Tone } from '@/modules/approvals/status';
import type { ApprovalStatus } from '@/modules/governance/types';

export const TONE_CLASS: Record<Tone, string> = {
  wait: 'bg-warning-soft text-warning border-transparent',
  ok: 'bg-success-soft text-success border-transparent',
  bad: 'bg-danger-soft text-destructive border-transparent',
  busy: 'bg-info-soft text-info border-transparent',
  muted: 'bg-muted text-muted-foreground border-transparent',
};

export function StatusBadge({ status, className }: { status: ApprovalStatus; className?: string }) {
  const s = STATUS[status];
  const Icon = s.icon;
  return (
    <Badge variant="outline" className={cn('gap-1 font-medium', TONE_CLASS[s.tone], className)}>
      <Icon className={cn('size-3.5', s.tone === 'busy' && 'animate-spin')} aria-hidden />
      {s.label}
    </Badge>
  );
}

/** A small badge for any tone, e.g. audit outcomes and service health. */
export function ToneBadge({ tone, children, className }: { tone: Tone; children: React.ReactNode; className?: string }) {
  return <Badge variant="outline" className={cn('gap-1 font-medium', TONE_CLASS[tone], className)}>{children}</Badge>;
}
