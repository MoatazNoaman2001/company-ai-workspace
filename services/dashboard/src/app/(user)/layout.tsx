import { cookies } from 'next/headers';
import { Suspense, type ReactNode } from 'react';
import { AppSidebar } from '@/components/app/app-sidebar';
import { SiteHeader } from '@/components/app/site-header';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { PendingBadge } from '@/modules/approvals/ui/pending-badge';
import { requireUser } from '@/modules/auth/current-user';
import { env } from '@/modules/config/env';

/**
 * The signed-in app shell (FR-16). The frame renders as soon as the user is known; the pending count streams
 * into the sidebar, and each page streams its own data below its header.
 */
export default async function UserLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const open = (await cookies()).get('sidebar_state')?.value !== 'false';
  return (
    <SidebarProvider defaultOpen={open}>
      <AppSidebar
        user={{ name: user.name, email: user.email, isAdmin: user.isAdmin }}
        chatUrl={env().LIBRECHAT_URL}
        pendingBadge={<Suspense fallback={null}><PendingBadge email={user.email} /></Suspense>}
      />
      <SidebarInset>
        <SiteHeader />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 lg:px-6 lg:py-8">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}
