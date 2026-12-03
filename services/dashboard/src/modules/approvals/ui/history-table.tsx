'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Pager, SearchInput, SortHeader, TableFrame, useTable } from '@/components/app/data-table';
import { StatusBadge } from '@/components/app/status-badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { amount, dateTime } from '@/lib/format';
import type { Approval, ApprovalStatus } from '../../governance/types';
import { linesSummary, titleOf, totalOf } from '../quotation';
import { actionLabel } from '../status';

const TABS: { key: string; label: string; match: (s: ApprovalStatus) => boolean; adminOnly?: boolean }[] = [
  { key: 'all', label: 'All', match: () => true },
  { key: 'pending', label: 'Waiting', match: (s) => s === 'pending', adminOnly: true },
  { key: 'done', label: 'Done', match: (s) => s === 'executed' },
  { key: 'failed', label: 'Failed', match: (s) => s === 'failed' },
  { key: 'closed', label: 'Rejected / expired', match: (s) => s === 'rejected' || s === 'expired' || s === 'stale' },
];

/**
 * Requests table: tabs by outcome, search, sortable date and amount, pages of 15.
 * `showRequester` adds the requester column (admin view).
 */
export function RequestsTable({ items, showRequester = false, emptyText, initialTab = 'all' }: {
  items: Approval[]; showRequester?: boolean; emptyText: string; initialTab?: string;
}) {
  const tabs = TABS.filter((x) => showRequester || !x.adminOnly);
  const [tab, setTab] = useState(tabs.some((x) => x.key === initialTab) ? initialTab : 'all');
  const match = tabs.find((t) => t.key === tab)!.match;
  const t = useTable(items, {
    text: (a) => `${a.summary} ${a.requester} ${titleOf(a)} ${linesSummary(a, 10)}`,
    sorters: { date: (a) => a.createdAt, amount: (a) => totalOf(a) ?? -1 },
    initialSort: { key: 'date', dir: 'desc' },
    pageSize: 15,
    filter: (a) => match(a.status),
  });
  const count = (m: (s: ApprovalStatus) => boolean) => items.filter((a) => m(a.status)).length;

  return (
    <TableFrame
      toolbar={
        <>
          <Tabs value={tab} onValueChange={(v) => { setTab(v); t.resetPage(); }}>
            <TabsList>
              {tabs.map((x) => (
                <TabsTrigger key={x.key} value={x.key}>
                  {x.label} <span className="text-muted-foreground tabular ml-1 text-xs">{count(x.match)}</span>
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <SearchInput value={t.query} onChange={t.setQuery} placeholder="Search customer, item, person…" />
        </>
      }
      footer={<Pager page={t.page} pages={t.pages} size={t.size} total={t.total} onPage={t.setPage} />}
    >
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            <TableHead className="w-36"><SortHeader label="Requested" k="date" sort={t.sort} onSort={t.toggleSort} /></TableHead>
            {showRequester ? <TableHead>Requester</TableHead> : null}
            <TableHead>Request</TableHead>
            <TableHead className="text-right"><SortHeader label="Amount (EGP)" k="amount" sort={t.sort} onSort={t.toggleSort} className="ml-auto" /></TableHead>
            <TableHead className="w-40">Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {t.rows.length ? t.rows.map((a) => {
            const total = totalOf(a);
            return (
              <TableRow key={a.id} className="group">
                <TableCell className="text-muted-foreground tabular whitespace-nowrap">{dateTime(a.createdAt)}</TableCell>
                {showRequester ? <TableCell className="max-w-48 truncate">{a.requester}</TableCell> : null}
                <TableCell className="max-w-0 min-w-56">
                  <Link href={`/actions/${a.id}`} className="block truncate font-medium hover:underline">{titleOf(a)}</Link>
                  <div className="text-muted-foreground truncate text-xs">{actionLabel(a.connector, a.action)}{linesSummary(a) ? ` · ${linesSummary(a)}` : ''}</div>
                </TableCell>
                <TableCell className="tabular text-right whitespace-nowrap">{total !== null ? amount(total) : '—'}</TableCell>
                <TableCell><StatusBadge status={a.status} /></TableCell>
              </TableRow>
            );
          }) : (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={showRequester ? 5 : 4} className="text-muted-foreground h-24 text-center">
                {t.query ? `Nothing matches “${t.query}”.` : emptyText}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </TableFrame>
  );
}
