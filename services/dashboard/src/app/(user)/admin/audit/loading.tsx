import { PageHeaderSkeleton, TableSkeleton } from '@/components/app/skeletons';
import { Skeleton } from '@/components/ui/skeleton';

export default function Loading() {
  return (
    <div className="space-y-6">
      <PageHeaderSkeleton />
      <Skeleton className="h-[74px] w-full rounded-xl" />
      <TableSkeleton rows={10} cols={5} />
    </div>
  );
}
