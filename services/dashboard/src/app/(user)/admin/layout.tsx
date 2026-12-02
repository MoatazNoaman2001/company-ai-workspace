import type { ReactNode } from 'react';
import { requireAdmin } from '@/modules/auth/current-user';
import { AdminNav } from '@/modules/admin/ui/AdminNav';

/** Admin area (FR-16). Non-admins get 404; each page and action checks again, and so does governance-api. */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireAdmin();
  return (
    <>
      <AdminNav />
      {children}
    </>
  );
}
