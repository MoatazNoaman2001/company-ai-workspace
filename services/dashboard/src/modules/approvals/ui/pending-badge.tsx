import { PendingCountBadge } from '@/components/app/app-sidebar';
import { listMyApprovals } from '../api';

/** Streams the number of requests waiting for the user into the sidebar. A failure just hides the badge. */
export async function PendingBadge({ email }: { email: string }) {
  const items = await listMyApprovals(email).catch(() => []);
  return <PendingCountBadge count={items.filter((a) => a.status === 'pending').length} />;
}
