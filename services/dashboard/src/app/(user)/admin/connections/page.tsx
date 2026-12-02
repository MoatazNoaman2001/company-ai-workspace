import { offboardUserAction } from '@/modules/admin/actions';
import { listAllConnections } from '@/modules/admin/api';
import { ConnectionsTable } from '@/modules/admin/ui/ConnectionsTable';
import { requireAdmin } from '@/modules/auth/current-user';
import { Notice } from '@/shared/ui/Notice';
import { PageHeader } from '@/shared/ui/PageHeader';

export const metadata = { title: 'Connections' };

const RESULT: Record<string, { tone: 'ok' | 'error' | 'info'; text: string }> = {
  revoked: { tone: 'ok', text: 'Revoked. The stored sign-in was deleted and revoked at the provider.' },
  offboarded: { tone: 'ok', text: 'All of that user’s stored connections were deleted and revoked.' },
  nothing: { tone: 'info', text: 'That user had no stored connections.' },
  invalid: { tone: 'error', text: 'That is not a valid email or connector.' },
  failed: { tone: 'error', text: 'It did not work. Try again.' },
};

export default async function AdminConnectionsPage({ searchParams }: PageProps<'/admin/connections'>) {
  const admin = await requireAdmin('/admin/connections');
  const q = await searchParams;
  const items = await listAllConnections(admin.email);
  const result = typeof q.result === 'string' ? RESULT[q.result] : undefined;
  return (
    <>
      <PageHeader title="Connections" intro="Accounts people connected for approved actions (the token vault). Tokens are never shown, only who connected what." />
      {result ? <Notice tone={result.tone}>{result.text}</Notice> : null}
      <ConnectionsTable items={items} />
      <section>
        <h2>Offboard a user</h2>
        <p className="muted small">When someone leaves: deletes every stored connection of that user and revokes it at the provider (FR-14). Also remove them from Google / Entra so they cannot sign in.</p>
        <form action={offboardUserAction} className="filters">
          <label>User email<input name="user" type="email" required placeholder="name@company.com" /></label>
          <div className="filter-buttons"><button className="btn btn-danger" type="submit">Remove all connections</button></div>
        </form>
      </section>
      <p className="muted small">Chat-side connections (the MCP menu in LibreChat) are stored by LibreChat; a user disconnects those there.</p>
    </>
  );
}
