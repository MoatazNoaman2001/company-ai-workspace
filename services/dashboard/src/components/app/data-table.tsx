'use client';

import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export type SortDir = 'asc' | 'desc';

/**
 * Client-side search, sort and pagination over rows the server already sent (at most a few hundred).
 * The search input stays responsive: filtering uses a deferred value.
 */
export function useTable<T, K extends string>(rows: T[], opts: {
  text: (row: T) => string;
  sorters: Record<K, (row: T) => number | string>;
  initialSort: { key: NoInfer<K>; dir: SortDir };
  pageSize?: number;
  filter?: (row: T) => boolean;
}) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState(opts.initialSort);
  const [page, setPage] = useState(0);
  const q = useDeferredValue(query.trim().toLowerCase());
  const size = opts.pageSize ?? 20;
  const { text, sorters, filter } = opts;

  const filtered = useMemo(() => {
    const out = rows.filter((r) => (!filter || filter(r)) && (!q || text(r).toLowerCase().includes(q)));
    const get = sorters[sort.key];
    return out.sort((a, b) => {
      const x = get(a);
      const y = get(b);
      const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
      return sort.dir === 'asc' ? c : -c;
    });
  }, [rows, q, sort, sorters, text, filter]);

  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(page, pages - 1);
  return {
    query, setQuery: (v: string) => { setQuery(v); setPage(0); },
    sort, toggleSort: (key: K) => setSort((s) => ({ key, dir: s.key === key && s.dir === 'desc' ? 'asc' : 'desc' })),
    page: current, setPage, pages, size,
    total: filtered.length,
    rows: filtered.slice(current * size, current * size + size),
    resetPage: () => setPage(0),
  };
}

export function SearchInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative w-full sm:max-w-xs">
      <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" aria-hidden />
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="h-9 pr-8 pl-8" aria-label={placeholder} />
      {value ? (
        <button type="button" onClick={() => onChange('')} className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2 -translate-y-1/2" aria-label="Clear search">
          <X className="size-4" />
        </button>
      ) : null}
    </div>
  );
}

/** A column heading that sorts. */
export function SortHeader<K extends string>({ label, k, sort, onSort, className }: {
  label: string; k: K; sort: { key: K; dir: SortDir }; onSort: (k: K) => void; className?: string;
}) {
  const active = sort.key === k;
  const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      onClick={() => onSort(k)}
      className={cn('hover:text-foreground -mx-1 inline-flex items-center gap-1 rounded px-1', active && 'text-foreground', className)}
      aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
    >
      {label}
      <Icon className={cn('size-3.5', !active && 'opacity-40')} aria-hidden />
    </button>
  );
}

/** "21–40 of 134" with previous / next. */
export function Pager({ page, pages, size, total, onPage }: { page: number; pages: number; size: number; total: number; onPage: (p: number) => void }) {
  if (total <= size) return total ? <p className="text-muted-foreground px-1 text-xs">{total.toLocaleString('en-US')} shown</p> : null;
  return (
    <div className="flex items-center justify-between gap-2 px-1">
      <p className="text-muted-foreground tabular text-xs">
        {(page * size + 1).toLocaleString('en-US')}–{Math.min(total, (page + 1) * size).toLocaleString('en-US')} of {total.toLocaleString('en-US')}
      </p>
      <div className="flex gap-1">
        <Button variant="outline" size="icon" className="size-8" disabled={page === 0} onClick={() => onPage(page - 1)} aria-label="Previous page"><ChevronLeft /></Button>
        <Button variant="outline" size="icon" className="size-8" disabled={page >= pages - 1} onClick={() => onPage(page + 1)} aria-label="Next page"><ChevronRight /></Button>
      </div>
    </div>
  );
}

/** Card frame around a table, with a toolbar row. */
export function TableFrame({ toolbar, children, footer }: { toolbar?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="space-y-3">
      {toolbar ? <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">{toolbar}</div> : null}
      <div className="bg-card overflow-hidden rounded-xl border">{children}</div>
      {footer}
    </div>
  );
}
