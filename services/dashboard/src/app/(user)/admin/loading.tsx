import { ChartSkeleton, ListSkeleton, PageHeaderSkeleton } from '@/components/app/skeletons';
import { StatGridSkeleton } from '@/components/app/stat-card';

export default function Loading() {
  return (
    <div className="space-y-8">
      <PageHeaderSkeleton />
      <div className="space-y-6">
        <ListSkeleton rows={2} />
        <StatGridSkeleton />
        <ChartSkeleton height={200} />
      </div>
    </div>
  );
}
