import { CardsSkeleton, PageHeaderSkeleton } from '@/components/app/skeletons';

export default function Loading() {
  return (
    <div className="space-y-8">
      <PageHeaderSkeleton actions />
      <CardsSkeleton count={4} />
    </div>
  );
}
