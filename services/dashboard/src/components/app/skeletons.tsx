import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

/** Skeletons shaped like the content they stand in for, so nothing jumps when the data arrives. */

export function PageHeaderSkeleton({ actions = false }: { actions?: boolean }) {
  return (
    <div className="flex items-end justify-between gap-4" aria-hidden>
      <div className="space-y-2">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      {actions ? <Skeleton className="h-9 w-40" /> : null}
    </div>
  );
}

export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <Card key={i} className="py-4">
          <CardContent className="flex items-center gap-4 px-4">
            <Skeleton className="size-10 rounded-lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/3" />
            </div>
            <div className="space-y-2 text-right">
              <Skeleton className="ml-auto h-5 w-28" />
              <Skeleton className="ml-auto h-3 w-20" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 6, cols = 5, toolbar = true }: { rows?: number; cols?: number; toolbar?: boolean }) {
  return (
    <div className="space-y-3" aria-hidden>
      {toolbar ? (
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-9 w-72" />
        </div>
      ) : null}
      <div className="bg-card overflow-hidden rounded-xl border">
        <div className="bg-muted/40 flex gap-4 border-b px-4 py-3">
          {Array.from({ length: cols }, (_, i) => <Skeleton key={i} className="h-3 flex-1" />)}
        </div>
        {Array.from({ length: rows }, (_, r) => (
          <div key={r} className="flex gap-4 border-b px-4 py-3.5 last:border-0">
            {Array.from({ length: cols }, (_, c) => <Skeleton key={c} className={c === 1 ? 'h-4 flex-[2]' : 'h-4 flex-1'} />)}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChartSkeleton({ height = 240 }: { height?: number }) {
  return (
    <Card aria-hidden>
      <CardHeader className="space-y-2">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-3 w-64" />
      </CardHeader>
      <CardContent>
        <div className="flex items-end gap-1.5" style={{ height }}>
          {Array.from({ length: 24 }, (_, i) => (
            <Skeleton key={i} className="flex-1 rounded-b-none" style={{ height: `${25 + ((i * 37) % 70)}%` }} />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export function CardsSkeleton({ count = 2 }: { count?: number }) {
  return (
    <div className="grid gap-4 md:grid-cols-2" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <Card key={i}>
          <CardHeader className="space-y-2">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-3 w-56" />
          </CardHeader>
          <CardContent className="space-y-2">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
            <Skeleton className="mt-4 h-9 w-36" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
