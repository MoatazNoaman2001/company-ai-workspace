'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Fragment } from 'react';
import {
  Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { Separator } from '@/components/ui/separator';
import { SidebarTrigger } from '@/components/ui/sidebar';

const NAMES: Record<string, string> = {
  actions: 'Pending actions', connections: 'Connections', usage: 'My usage', admin: 'Admin', approvals: 'Approvals',
  spend: 'Spend', audit: 'Audit log', health: 'Health',
};

/** Breadcrumbs from the URL. An id segment (a request) shows as "Request". */
function crumbs(path: string) {
  const parts = path.split('/').filter(Boolean);
  return parts.map((p, i) => ({
    href: `/${parts.slice(0, i + 1).join('/')}`,
    label: NAMES[p] ?? (/^[0-9a-f-]{36}$/.test(p) ? 'Request' : p),
  }));
}

export function SiteHeader() {
  const path = usePathname();
  const items = crumbs(path);
  // Under /admin, "Connections" means the admin vault page.
  if (items[0]?.label === 'Admin' && items[1]?.label === 'Connections') items[1].label = 'Vault connections';
  return (
    <header className="bg-background/80 sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b backdrop-blur-sm transition-[width,height] ease-linear md:rounded-t-xl">
      <div className="flex w-full items-center gap-2 px-4 lg:px-6">
        <SidebarTrigger className="-ml-1" />
        <Separator orientation="vertical" className="mx-1 data-[orientation=vertical]:h-4" />
        <Breadcrumb>
          <BreadcrumbList>
            {items.map((c, i) => (
              <Fragment key={c.href}>
                {i ? <BreadcrumbSeparator /> : null}
                <BreadcrumbItem>
                  {i === items.length - 1 ? <BreadcrumbPage>{c.label}</BreadcrumbPage> : <BreadcrumbLink asChild><Link href={c.href}>{c.label}</Link></BreadcrumbLink>}
                </BreadcrumbItem>
              </Fragment>
            ))}
          </BreadcrumbList>
        </Breadcrumb>
      </div>
    </header>
  );
}
