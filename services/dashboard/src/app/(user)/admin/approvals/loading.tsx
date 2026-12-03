import { PageHeaderSkeleton, TableSkeleton } from '@/components/app/skeletons';

export default function Loading() {
  return (
    <div className="space-y-8">
      <PageHeaderSkeleton />
      <TableSkeleton rows={8} cols={5} />
    </div>
  );
}
