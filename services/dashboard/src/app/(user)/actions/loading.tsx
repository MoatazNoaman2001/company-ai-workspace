import { PageHeaderSkeleton } from '@/components/app/skeletons';
import { RequestsSkeleton } from '@/modules/approvals/ui/skeletons';

export default function Loading() {
  return (
    <div className="space-y-8">
      <PageHeaderSkeleton actions />
      <RequestsSkeleton />
    </div>
  );
}
