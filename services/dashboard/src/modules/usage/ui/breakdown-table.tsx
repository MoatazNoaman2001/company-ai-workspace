import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { compact, usd } from '@/lib/format';
import type { UsageTotals } from '../../governance/types';

/** Per model or per user: replies, tokens, cost, and each row's share of the cost as a bar and a percentage. */
export function BreakdownTable({ rows, label, empty }: { rows: (UsageTotals & { key: string })[]; label: string; empty: string }) {
  if (!rows.length) return <p className="text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm">{empty}</p>;
  const total = rows.reduce((s, r) => s + r.usd, 0) || 1;
  return (
    <div className="bg-card overflow-hidden rounded-xl border">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            <TableHead>{label}</TableHead>
            <TableHead className="text-right">Replies</TableHead>
            <TableHead className="text-right">Tokens in / out</TableHead>
            <TableHead className="text-right">Est. cost</TableHead>
            <TableHead className="w-[28%]">Share of cost</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => {
            const share = r.usd / total;
            return (
              <TableRow key={r.key}>
                <TableCell className="max-w-56 truncate font-medium">{r.key}</TableCell>
                <TableCell className="tabular text-right">{r.replies}</TableCell>
                <TableCell className="tabular text-muted-foreground text-right">{compact(r.promptTokens)} / {compact(r.completionTokens)}</TableCell>
                <TableCell className="tabular text-right font-medium">{usd(r.usd)}</TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <div className="bg-muted h-2 flex-1 overflow-hidden rounded-full">
                      <div className="h-full rounded-full bg-[var(--chart-1)]" style={{ width: `${Math.max(share * 100, share > 0 ? 2 : 0)}%` }} />
                    </div>
                    <span className="tabular text-muted-foreground w-10 text-right text-xs">{Math.round(share * 100)}%</span>
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
