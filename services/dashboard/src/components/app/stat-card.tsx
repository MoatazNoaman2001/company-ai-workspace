import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/** One headline number: label, value, and the context that makes it meaningful. */
export function StatCard({ label, value, hint, icon: Icon, tone }: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: LucideIcon;
  tone?: 'default' | 'warning' | 'danger' | 'success';
}) {
  return (
    <Card className="gap-0 py-4">
      <CardContent className="space-y-1.5 px-4">
        <div className="text-muted-foreground flex items-center justify-between gap-2 text-sm">
          <span>{label}</span>
          {Icon ? (
            <Icon
              className={cn('size-4', tone === 'warning' && 'text-warning', tone === 'danger' && 'text-destructive', tone === 'success' && 'text-success')}
              aria-hidden
            />
          ) : null}
        </div>
        <div className="tabular text-2xl font-semibold tracking-tight">{value}</div>
        {hint ? <div className="text-muted-foreground text-xs">{hint}</div> : null}
      </CardContent>
    </Card>
  );
}

export function StatCardSkeleton() {
  return (
    <Card className="gap-0 py-4">
      <CardContent className="space-y-2.5 px-4">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-7 w-20" />
        <Skeleton className="h-3 w-32" />
      </CardContent>
    </Card>
  );
}

export function StatGrid({ children, cols = 4 }: { children: ReactNode; cols?: 2 | 4 }) {
  return <div className={cols === 2 ? 'grid gap-3 sm:grid-cols-2' : 'grid gap-3 sm:grid-cols-2 xl:grid-cols-4'}>{children}</div>;
}

export function StatGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <StatGrid>
      {Array.from({ length: count }, (_, i) => <StatCardSkeleton key={i} />)}
    </StatGrid>
  );
}
