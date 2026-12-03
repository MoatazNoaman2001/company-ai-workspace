import type { Approval, QuotationPreview } from '../governance/types';

export const isQuotation = (after: Approval['after']): after is QuotationPreview =>
  (after as { kind?: unknown } | null)?.kind === 'quotation';

/** The amount to show for a request, if it has one. */
export const totalOf = (a: Approval): number | null => {
  const t = (a.after as { total?: unknown } | null)?.total;
  return typeof t === 'number' ? t : null;
};

/** "CP-50 ×2, SP-9 ×20" (first items) for list rows. */
export function linesSummary(a: Approval, max = 3): string {
  if (!isQuotation(a.after)) return '';
  const parts = a.after.lines.slice(0, max).map((l) => `${l.itemCode} ×${l.qty}`);
  const more = a.after.lines.length - max;
  return more > 0 ? `${parts.join(', ')} +${more} more` : parts.join(', ');
}

/** The customer for quotation requests, else the summary. */
export const titleOf = (a: Approval) => (isQuotation(a.after) ? a.after.customer : a.summary);
