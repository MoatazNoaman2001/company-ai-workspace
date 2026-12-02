import { getHealth } from '@/modules/admin/api';
import { HealthTable } from '@/modules/admin/ui/HealthTable';
import { requireAdmin } from '@/modules/auth/current-user';
import { PageHeader } from '@/shared/ui/PageHeader';

export const metadata = { title: 'Health' };

export default async function HealthPage() {
  const admin = await requireAdmin('/admin/health');
  const report = await getHealth(admin.email);
  return (
    <>
      <PageHeader title="Health" intro="Each service, checked live by governance-api. Reload the page to check again." />
      <HealthTable report={report} />
    </>
  );
}
