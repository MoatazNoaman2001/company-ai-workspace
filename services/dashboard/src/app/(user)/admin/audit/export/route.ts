import type { NextRequest } from 'next/server';
import { parseAuditFilter } from '@/modules/admin/audit-filter';
import { exportAuditCsv } from '@/modules/admin/api';
import { currentUser } from '@/modules/auth/current-user';

/** FR-12 CSV export of the filtered audit log. Admins only; governance-api checks again. */
export async function GET(req: NextRequest) {
  const user = await currentUser();
  if (!user?.isAdmin) return new Response('Not found', { status: 404 });
  const f = parseAuditFilter(Object.fromEntries(req.nextUrl.searchParams));
  const csv = await exportAuditCsv(user.email, f);
  const day = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="audit-${day}.csv"`,
      'cache-control': 'no-store',
    },
  });
}
