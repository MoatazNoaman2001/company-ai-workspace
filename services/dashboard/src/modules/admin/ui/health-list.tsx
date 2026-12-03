import { cn } from '@/lib/utils';
import type { HealthReport } from '../../governance/types';

/** Compact service status: a dot, the name, what it does, and how fast it answered. */
export function HealthList({ report }: { report: HealthReport }) {
  return (
    <ul className="divide-y">
      {report.checks.map((c) => (
        <li key={c.name} className="flex items-center gap-3 py-2.5 text-sm">
          <span className="relative flex size-2.5 shrink-0" aria-hidden>
            {c.ok ? null : <span className="bg-destructive absolute inline-flex size-full animate-ping rounded-full opacity-60" />}
            <span className={cn('relative inline-flex size-2.5 rounded-full', c.ok ? 'bg-success' : 'bg-destructive')} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="font-medium">{c.role}</span>
            <span className="text-muted-foreground ml-2 font-mono text-xs">{c.name}</span>
          </span>
          <span className={cn('tabular text-xs', c.ok ? 'text-muted-foreground' : 'text-destructive font-medium')}>
            {c.ok ? `${c.ms} ms` : c.detail}
          </span>
          <span className="sr-only">{c.ok ? 'up' : 'down'}</span>
        </li>
      ))}
    </ul>
  );
}
