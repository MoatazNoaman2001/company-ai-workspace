import { ListSkeleton, TableSkeleton } from '@/components/app/skeletons';
import { Skeleton } from '@/components/ui/skeleton';

/** "Waiting for you" cards and the history table, while they load. */
export function RequestsSkeleton() {
  return (
    <div className="space-y-10" aria-busy>
      <div className="space-y-3"><Skeleton className="h-5 w-40" /><Skeleton className="h-4 w-72" /><ListSkeleton rows={2} /></div>
      <div className="space-y-3"><Skeleton className="h-5 w-24" /><Skeleton className="h-4 w-80" /><TableSkeleton rows={5} cols={4} /></div>
    </div>
  );
}
