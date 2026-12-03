'use client';

import { ArrowUpRight, Bot, ChevronRight, KeyRound, ShieldCheck, UserCog, Wrench, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { Fragment, useState } from 'react';
import { Pager, SearchInput, TableFrame, useTable } from '@/components/app/data-table';
import { ToneBadge } from '@/components/app/status-badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { dateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { Tone } from '../../approvals/status';
import type { AuditEvent } from '../../governance/types';

const KIND: Record<string, { label: string; icon: LucideIcon }> = {
  tool_call: { label: 'Tool call', icon: Wrench },
  approval: { label: 'Approval', icon: ShieldCheck },
  connection: { label: 'Connection', icon: KeyRound },
  model_call: { label: 'Model call', icon: Bot },
  admin: { label: 'Admin', icon: UserCog },
};

const OK = new Set(['ok', 'executed', 'connected', 'requested', 'approved']);
const BAD = new Set(['failed', 'error', 'forbidden', 'unauthorized', 'upstream', 'connect_refused', 'invalid', 'not_found']);
const tone = (o: string): Tone => (OK.has(o) ? 'ok' : BAD.has(o) ? 'bad' : 'muted');

/** Details as label/value pairs. They never contain tokens or file contents (a governance-api rule). */
function Details({ e }: { e: AuditEvent }) {
  const entries = Object.entries(e.details ?? {}).filter(([, v]) => v !== null && v !== undefined && v !== '');
  return (
    <div className="grid gap-4 p-4 sm:grid-cols-[1fr_auto]">
      <dl className="grid min-w-0 grid-cols-[max-content_minmax(0,1fr)] gap-x-6 gap-y-1.5 text-xs">
        <dt className="text-muted-foreground">Time</dt><dd className="tabular">{new Date(e.ts).toISOString()}</dd>
        <dt className="text-muted-foreground">Event id</dt><dd className="tabular font-mono">{e.id}</dd>
        {entries.map(([k, v]) => (
          <Fragment key={k}>
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="min-w-0 font-mono break-all whitespace-pre-wrap">{typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v)}</dd>
          </Fragment>
        ))}
      </dl>
      {e.request_id ? (
        <Link href={`/actions/${e.request_id}`} className="text-primary inline-flex items-center gap-1 self-start text-xs font-medium hover:underline">
          Open request <ArrowUpRight className="size-3.5" />
        </Link>
      ) : null}
    </div>
  );
}

/** The audit log: search within the loaded rows, pages of 25, click a row for its details. */
export function AuditTable({ events, limit }: { events: AuditEvent[]; limit: number }) {
  const [open, setOpen] = useState<string | null>(null);
  const t = useTable(events, {
    text: (e) => `${e.actor_email} ${e.connector ?? ''} ${e.tool ?? ''} ${e.action ?? ''} ${e.outcome} ${JSON.stringify(e.details ?? {})}`,
    sorters: { ts: (e) => e.ts },
    initialSort: { key: 'ts', dir: 'desc' },
    pageSize: 25,
  });
  return (
    <TableFrame
      toolbar={
        <>
          <p className="text-muted-foreground text-sm">
            <span className="text-foreground tabular font-medium">{events.length.toLocaleString('en-US')}</span> events
            {events.length === limit ? ` (newest ${limit}; narrow the filters or export CSV for more)` : ''}
          </p>
          <SearchInput value={t.query} onChange={t.setQuery} placeholder="Search in these events…" />
        </>
      }
      footer={<Pager page={t.page} pages={t.pages} size={t.size} total={t.total} onPage={t.setPage} />}
    >
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            <TableHead className="w-8" />
            <TableHead className="w-36">Time</TableHead>
            <TableHead>Who</TableHead>
            <TableHead>What</TableHead>
            <TableHead>Outcome</TableHead>
            <TableHead className="text-right">ms</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {t.rows.length ? t.rows.map((e) => {
            const k = KIND[e.kind] ?? { label: e.kind, icon: Wrench };
            const isOpen = open === e.id;
            return (
              <Fragment key={e.id}>
                <TableRow className={cn('cursor-pointer', isOpen && 'bg-muted/40')} onClick={() => setOpen(isOpen ? null : e.id)} aria-expanded={isOpen}>
                  <TableCell className="pr-0"><ChevronRight className={cn('text-muted-foreground size-4 transition-transform', isOpen && 'rotate-90')} aria-hidden /></TableCell>
                  <TableCell className="tabular text-muted-foreground whitespace-nowrap">{dateTime(e.ts)}</TableCell>
                  <TableCell className="max-w-52 truncate">{e.actor_email}</TableCell>
                  <TableCell className="max-w-0 min-w-56">
                    <div className="flex items-center gap-2 truncate">
                      <k.icon className="text-muted-foreground size-4 shrink-0" aria-label={k.label} />
                      <span className="truncate">
                        <span className="font-medium">{e.tool ?? e.action ?? k.label}</span>
                        {e.connector ? <span className="text-muted-foreground"> · {e.connector}</span> : null}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell><ToneBadge tone={tone(e.outcome)}>{e.outcome.replace(/_/g, ' ')}</ToneBadge></TableCell>
                  <TableCell className="tabular text-muted-foreground text-right">{e.duration_ms ?? ''}</TableCell>
                </TableRow>
                {isOpen ? (
                  <TableRow className="bg-muted/20 hover:bg-muted/20">
                    <TableCell colSpan={6} className="max-w-0 p-0 whitespace-normal"><Details e={e} /></TableCell>
                  </TableRow>
                ) : null}
              </Fragment>
            );
          }) : (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={6} className="text-muted-foreground h-24 text-center">{t.query ? `Nothing matches “${t.query}”.` : 'No events match these filters.'}</TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </TableFrame>
  );
}
