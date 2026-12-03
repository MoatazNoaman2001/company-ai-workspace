import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { amount, dateOnly, money } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { QuotationPreview } from '../../governance/types';

/**
 * The quotation as a document: who it is for, every line, and a totals box that shows how the discount gets
 * from list price to net. These numbers are computed by governance-api from the exact request it will run.
 */
export function QuotationDocument({ q, requester, createdAt }: { q: QuotationPreview; requester: string; createdAt: string }) {
  const listTotal = q.listTotal ?? q.lines.reduce((s, l) => s + l.qty * l.listPrice, 0);
  const discountTotal = q.discountTotal ?? Math.max(0, listTotal - q.net);
  const units = q.lines.reduce((s, l) => s + l.qty, 0);
  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="bg-muted/40 grid gap-6 border-b p-6 sm:grid-cols-3">
        <div className="space-y-1 sm:col-span-1">
          <div className="text-muted-foreground text-xs font-medium tracking-wide uppercase">Quotation for</div>
          <div className="text-lg leading-snug font-semibold">{q.customer}</div>
          {q.tier ? <Badge variant="secondary" className="font-normal">{q.tier} tier</Badge> : null}
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:col-span-2">
          <div><dt className="text-muted-foreground text-xs">Valid until</dt><dd className="font-medium">{dateOnly(`${q.validTill}T12:00:00Z`)}</dd></div>
          <div><dt className="text-muted-foreground text-xs">Prepared</dt><dd className="font-medium">{dateOnly(createdAt)}</dd></div>
          <div><dt className="text-muted-foreground text-xs">Requested by</dt><dd className="truncate font-medium">{requester}</dd></div>
          <div><dt className="text-muted-foreground text-xs">Lines</dt><dd className="font-medium tabular">{q.lines.length} · {units.toLocaleString('en-US')} units</dd></div>
        </dl>
      </div>

      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="pl-6">Item</TableHead>
            <TableHead className="text-right">Qty</TableHead>
            <TableHead className="text-right">List price</TableHead>
            <TableHead className="text-right">Discount</TableHead>
            <TableHead className="text-right">Unit price</TableHead>
            <TableHead className="pr-6 text-right">Net ({q.currency})</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {q.lines.map((l, i) => {
            const over = l.policyMaxDiscount !== undefined && l.discountPercent > l.policyMaxDiscount;
            return (
              <TableRow key={`${l.itemCode}-${i}`} className="hover:bg-transparent">
                <TableCell className="pl-6">
                  <div className="font-medium">{l.itemCode}</div>
                  {l.itemName && l.itemName !== l.itemCode ? <div className="text-muted-foreground text-xs">{l.itemName}</div> : null}
                </TableCell>
                <TableCell className="tabular text-right">{l.qty.toLocaleString('en-US')}</TableCell>
                <TableCell className="tabular text-right">{amount(l.listPrice)}</TableCell>
                <TableCell className="tabular text-right">
                  {l.policyMaxDiscount !== undefined ? (
                    <Tooltip>
                      <TooltipTrigger className={cn('underline decoration-dotted underline-offset-4', over && 'text-destructive font-medium')}>
                        {l.discountPercent}%
                      </TooltipTrigger>
                      <TooltipContent>Pricing policy allows up to {l.policyMaxDiscount}% for {l.qty} units{q.tier ? ` at ${q.tier} tier` : ''}.</TooltipContent>
                    </Tooltip>
                  ) : `${l.discountPercent}%`}
                </TableCell>
                <TableCell className="tabular text-right">{amount(l.rate)}</TableCell>
                <TableCell className="tabular pr-6 text-right font-medium">{amount(l.net)}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      <CardContent className="flex justify-end border-t p-6">
        <dl className="tabular w-full max-w-xs space-y-2 text-sm">
          <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal at list price</dt><dd>{amount(listTotal)}</dd></div>
          {discountTotal > 0 ? (
            <div className="flex justify-between"><dt className="text-muted-foreground">Discounts</dt><dd className="text-success">−{amount(discountTotal)}</dd></div>
          ) : null}
          <div className="flex justify-between"><dt className="text-muted-foreground">Net</dt><dd>{amount(q.net)}</dd></div>
          <div className="flex justify-between"><dt className="text-muted-foreground">VAT {q.vatRate}%</dt><dd>{amount(q.vat)}</dd></div>
          <Separator />
          <div className="flex items-baseline justify-between pt-1">
            <dt className="font-medium">Total</dt>
            <dd className="text-xl font-semibold">{money(q.total, q.currency)}</dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}
