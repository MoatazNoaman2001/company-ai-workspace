import { Info } from 'lucide-react';
import { Suspense } from 'react';
import { PageHeader } from '@/components/app/page-header';
import { TableSkeleton } from '@/components/app/skeletons';
import { listAllConnections } from '@/modules/admin/api';
import { OffboardCard, VaultConnectionsTable } from '@/modules/admin/ui/vault-connections';
import { requireAdmin } from '@/modules/auth/current-user';

export const metadata = { title: 'Vault connections' };

async function Connections({ admin }: { admin: string }) {
  const items = await listAllConnections(admin);
  return <div className="appear"><VaultConnectionsTable items={items} /></div>;
}

export default async function AdminConnectionsPage() {
  const admin = await requireAdmin('/admin/connections');
  return (
    <div className="space-y-8">
      <PageHeader title="Vault connections" description="Accounts people connected so confirmed actions can run as them (the token vault). Tokens are never shown — only who connected what, and when." />
      <Suspense fallback={<TableSkeleton rows={4} cols={5} />}>
        <Connections admin={admin.email} />
      </Suspense>
      <OffboardCard />
      <p className="text-muted-foreground flex items-start gap-2 text-xs">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        Chat-side connections (the MCP menu in LibreChat, used for reading) are stored by LibreChat; people disconnect those there.
      </p>
    </div>
  );
}
