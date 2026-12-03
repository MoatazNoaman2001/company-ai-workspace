import { PageHeaderSkeleton } from '@/components/app/skeletons';
import { UsageSkeleton } from '@/modules/usage/ui/usage-skeleton';

export default function Loading() {
  return (
    <div className="space-y-8">
      <PageHeaderSkeleton actions />
      <UsageSkeleton side={false} />
    </div>
  );
}
