'use client';

import {
  Activity, BadgeCheck, ChartColumn, ClipboardList, Gauge, Inbox, KeyRound, LayoutDashboard, Link2, ScrollText, ShieldCheck, Wallet,
  type LucideIcon,
} from 'lucide-react';
import Link, { useLinkStatus } from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu,
  SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, SidebarRail,
} from '@/components/ui/sidebar';
import { Spinner } from '@/components/ui/spinner';
import { UserMenu, type MenuUser } from './user-menu';

interface Item { href: string; label: string; icon: LucideIcon; exact?: boolean }

const WORKSPACE: Item[] = [
  { href: '/actions', label: 'Pending actions', icon: Inbox },
  { href: '/connections', label: 'Connections', icon: Link2 },
  { href: '/usage', label: 'My usage', icon: Gauge },
];

const ADMIN: Item[] = [
  { href: '/admin', label: 'Overview', icon: LayoutDashboard, exact: true },
  { href: '/admin/approvals', label: 'Approvals', icon: ClipboardList },
  { href: '/admin/spend', label: 'Spend', icon: Wallet },
  { href: '/admin/audit', label: 'Audit log', icon: ScrollText },
  { href: '/admin/connections', label: 'Vault connections', icon: KeyRound },
  { href: '/admin/health', label: 'Health', icon: Activity },
];

/** Shows a spinner on the link being opened, so a click always gets instant feedback. */
function PendingIcon({ icon: Icon }: { icon: LucideIcon }) {
  const { pending } = useLinkStatus();
  return pending ? <Spinner className="size-4" /> : <Icon />;
}

function NavItem({ item, path, badge }: { item: Item; path: string; badge?: ReactNode }) {
  const active = item.exact ? path === item.href : path === item.href || path.startsWith(`${item.href}/`);
  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild isActive={active} tooltip={item.label}>
        <Link href={item.href}>
          <PendingIcon icon={item.icon} />
          <span>{item.label}</span>
        </Link>
      </SidebarMenuButton>
      {badge}
    </SidebarMenuItem>
  );
}

/**
 * Navigation. `pendingBadge` is a server component streamed in (the count of requests waiting), so the sidebar
 * never waits for data before it appears.
 */
export function AppSidebar({ user, chatUrl, pendingBadge }: { user: MenuUser; chatUrl?: string; pendingBadge?: ReactNode }) {
  const path = usePathname();
  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link href="/actions">
                <div className="bg-primary text-primary-foreground flex aspect-square size-8 items-center justify-center rounded-lg">
                  <ShieldCheck className="size-4" />
                </div>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-semibold">Company AI</span>
                  <span className="text-muted-foreground truncate text-xs">Governance</span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Workspace</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {WORKSPACE.map((item) => (
                <NavItem key={item.href} item={item} path={path} badge={item.href === '/actions' ? pendingBadge : undefined} />
              ))}
              {chatUrl ? (
                <SidebarMenuItem>
                  <SidebarMenuButton asChild tooltip="Open the chat">
                    <a href={chatUrl}>
                      <BadgeCheck />
                      <span>Assistant chat</span>
                      <span className="text-muted-foreground ml-auto text-xs" aria-hidden>↗</span>
                    </a>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ) : null}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        {user.isAdmin ? (
          <SidebarGroup>
            <SidebarGroupLabel>Admin</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {ADMIN.map((item) => <NavItem key={item.href} item={item} path={path} />)}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ) : null}
        <SidebarGroup className="mt-auto group-data-[collapsible=icon]:hidden">
          <SidebarGroupContent>
            <div className="text-muted-foreground flex items-start gap-2 rounded-lg border border-dashed p-3 text-xs leading-relaxed">
              <ChartColumn className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              The assistant never changes anything by itself. Every change waits here for a person to confirm.
            </div>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <UserMenu user={user} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

/** The streamed count next to "Pending actions". */
export function PendingCountBadge({ count }: { count: number }) {
  return count ? <SidebarMenuBadge className="bg-warning-soft text-warning rounded-full">{count}</SidebarMenuBadge> : null;
}
