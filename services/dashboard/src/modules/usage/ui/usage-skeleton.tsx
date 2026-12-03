import { ChartSkeleton, TableSkeleton } from '@/components/app/skeletons';
import { StatGridSkeleton } from '@/components/app/stat-card';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

/** Same shape as the usage and spend pages: four numbers, chart beside a side card, then a table. */
export function UsageSkeleton({ side = true }: { side?: boolean }) {
  return (
    <div className="space-y-6" aria-busy>
      <StatGridSkeleton />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className={side ? 'lg:col-span-2' : 'lg:col-span-3'}><ChartSkeleton /></div>
        {side ? (
          <Card>
            <CardHeader className="space-y-2"><Skeleton className="h-5 w-36" /><Skeleton className="h-3 w-48" /></CardHeader>
            <CardContent className="space-y-3"><Skeleton className="h-7 w-24" /><Skeleton className="h-2 w-full" /><Skeleton className="h-3 w-40" /></CardContent>
          </Card>
        ) : null}
      </div>
      <TableSkeleton rows={3} cols={5} toolbar={false} />
    </div>
  );
}
