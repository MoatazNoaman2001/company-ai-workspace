'use client';

import { Download, Filter, X } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { AUDIT_KINDS, toPageQuery, type AuditFilter } from '../audit-filter';

const KIND_LABEL: Record<string, string> = {
  tool_call: 'Tool calls', approval: 'Approvals', connection: 'Connections', model_call: 'Model calls', admin: 'Admin',
};

/**
 * Filters live in the URL, so a filtered view can be bookmarked or sent to another Admin. Applying keeps the
 * current table on screen with a spinner until the new rows arrive.
 */
export function AuditFilters({ f }: { f: AuditFilter }) {
  const router = useRouter();
  const path = usePathname();
  const [pending, start] = useTransition();
  const active = Object.values(f).some(Boolean);
  const qs = toPageQuery(f);

  function apply(form: FormData) {
    const next: AuditFilter = {
      actor: String(form.get('actor') ?? '') || undefined,
      connector: String(form.get('connector') ?? '') || undefined,
      kind: (['', 'all'].includes(String(form.get('kind') ?? '')) ? undefined : String(form.get('kind'))) as AuditFilter['kind'],
      from: String(form.get('from') ?? '') || undefined,
      to: String(form.get('to') ?? '') || undefined,
    };
    const q = toPageQuery(next);
    start(() => router.push(q ? `${path}?${q}` : path, { scroll: false }));
  }

  return (
    <form action={apply} className="bg-card grid gap-3 rounded-xl border p-4 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_0.9fr_0.8fr_0.8fr_auto] lg:items-end">
      <div className="space-y-1.5"><Label htmlFor="actor" className="text-xs">User</Label><Input id="actor" name="actor" type="search" defaultValue={f.actor ?? ''} placeholder="name@gmail.com" className="h-9" /></div>
      <div className="space-y-1.5"><Label htmlFor="connector" className="text-xs">Connector</Label><Input id="connector" name="connector" type="search" defaultValue={f.connector ?? ''} placeholder="erpnext" className="h-9" /></div>
      <div className="space-y-1.5">
        <Label className="text-xs">Kind</Label>
        <Select name="kind" defaultValue={f.kind ?? 'all'}>
          <SelectTrigger className="h-9 w-full"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All kinds</SelectItem>
            {AUDIT_KINDS.map((k) => <SelectItem key={k} value={k}>{KIND_LABEL[k] ?? k}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5"><Label htmlFor="from" className="text-xs">From</Label><Input id="from" name="from" type="date" defaultValue={f.from ?? ''} className="h-9" /></div>
      <div className="space-y-1.5"><Label htmlFor="to" className="text-xs">To</Label><Input id="to" name="to" type="date" defaultValue={f.to ?? ''} className="h-9" /></div>
      <div className="flex gap-2">
        <Button type="submit" size="sm" className="h-9" disabled={pending}>{pending ? <Spinner /> : <Filter />} Apply</Button>
        {active ? <Button type="button" size="sm" variant="ghost" className="h-9" onClick={() => start(() => router.push(path))} aria-label="Clear filters"><X /></Button> : null}
        <Button asChild size="sm" variant="outline" className="h-9"><a href={`/admin/audit/export${qs ? `?${qs}` : ''}`} download><Download /> CSV</a></Button>
      </div>
    </form>
  );
}
