import { CardsSkeleton, PageHeaderSkeleton, TableSkeleton } from '@/components/app/skeletons';

export default function Loading() {
  return (
    <div className="space-y-8">
      <PageHeaderSkeleton />
      <TableSkeleton rows={4} cols={5} />
      <CardsSkeleton count={1} />
    </div>
  );
}
