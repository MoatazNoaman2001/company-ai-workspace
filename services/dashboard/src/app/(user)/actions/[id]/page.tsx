import { Hash } from 'lucide-react';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/app/page-header';
import { StatusBadge } from '@/components/app/status-badge';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { getApproval } from '@/modules/approvals/api';
import { isQuotation, totalOf } from '@/modules/approvals/quotation';
import { actionLabel, RISK } from '@/modules/approvals/status';
import { DecisionPanel } from '@/modules/approvals/ui/decision-panel';
import { QuotationDocument } from '@/modules/approvals/ui/quotation-document';
import { RequestTimeline } from '@/modules/approvals/ui/request-timeline';
import { ResultCallout } from '@/modules/approvals/ui/result-callout';
import { requireUser } from '@/modules/auth/current-user';
import { GovernanceError } from '@/modules/governance/client';
import type { Approval } from '@/modules/governance/types';
import { money } from '@/lib/format';

export const metadata = { title: 'Review request' };

export default async function ActionPage({ params }: PageProps<'/actions/[id]'>) {
  const { id } = await params;
  const user = await requireUser(`/actions/${id}`);
  let a: Approval;
  try {
    a = await getApproval(user.email, id);
  } catch (err) {
    // governance-api answers 404 for "missing" and "not yours" alike.
    if (err instanceof GovernanceError && err.status === 404) notFound();
    throw err;
  }
  const mine = a.requester === user.email;
  const total = totalOf(a);
  const risk = RISK[a.riskLevel];
  const canDecide = a.status === 'pending' && (mine || user.isAdmin);

  return (
    <div className="appear space-y-6">
      <PageHeader
        eyebrow={actionLabel(a.connector, a.action)}
        title={isQuotation(a.after) ? `Quotation for ${a.after.customer}` : a.summary}
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <StatusBadge status={a.status} />
            <Tooltip>
              <TooltipTrigger asChild><Badge variant="outline" className="font-normal">{risk.label}</Badge></TooltipTrigger>
              <TooltipContent className="max-w-64">{risk.explain}</TooltipContent>
            </Tooltip>
            {total !== null ? <span className="text-foreground tabular font-medium">{money(total)}</span> : null}
          </span>
        }
      />

      <ResultCallout a={a} />

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {isQuotation(a.after) ? (
            <QuotationDocument q={a.after} requester={a.requester} createdAt={a.createdAt} />
          ) : a.after ? (
            <Card>
              <CardHeader><CardTitle className="text-sm">Change</CardTitle></CardHeader>
              <CardContent><pre className="bg-muted overflow-x-auto rounded-lg p-4 font-mono text-xs">{JSON.stringify(a.after, null, 2)}</pre></CardContent>
            </Card>
          ) : null}
        </div>
        <div className="space-y-6">
          {canDecide ? (
            <DecisionPanel id={a.id} total={total} expiresAt={a.expiresAt} canConfirm={mine} requester={a.requester} />
          ) : null}
          <RequestTimeline a={a} />
          <p className="text-muted-foreground flex items-center gap-1.5 px-1 font-mono text-[11px]" title="Request id (for support and the audit log)">
            <Hash className="size-3" aria-hidden /> {a.id}
          </p>
        </div>
      </div>
    </div>
  );
}
