import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getApproval } from '@/modules/approvals/api';
import { actionLabel, STATUS } from '@/modules/approvals/status';
import { DecisionForm } from '@/modules/approvals/ui/DecisionForm';
import { QuotationTable } from '@/modules/approvals/ui/QuotationTable';
import { ResultPanel } from '@/modules/approvals/ui/ResultPanel';
import { requireUser } from '@/modules/auth/current-user';
import { GovernanceError } from '@/modules/governance/client';
import type { Approval, QuotationPreview } from '@/modules/governance/types';
import { dateTime, timeLeft } from '@/shared/format';
import { Badge } from '@/shared/ui/Badge';
import { PageHeader } from '@/shared/ui/PageHeader';

export const metadata = { title: 'Review action' };

const isQuotation = (a: Approval['after']): a is QuotationPreview => (a as { kind?: unknown } | null)?.kind === 'quotation';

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
  const s = STATUS[a.status];
  return (
    <>
      <p className="crumb"><Link href="/actions">← My pending actions</Link></p>
      <PageHeader title={a.summary} intro={actionLabel(a.connector, a.action)}>
        <Badge tone={s.tone}>{s.label}</Badge>
      </PageHeader>

      <dl className="meta">
        <div><dt>Requested</dt><dd>{dateTime(a.createdAt)}{mine ? '' : ` by ${a.requester}`}</dd></div>
        {a.status === 'pending' ? <div><dt>Expires</dt><dd>{dateTime(a.expiresAt)} ({timeLeft(a.expiresAt)})</dd></div> : null}
        {a.decidedAt ? <div><dt>Decided</dt><dd>{dateTime(a.decidedAt)} by {a.decidedBy}</dd></div> : null}
        <div><dt>Risk</dt><dd className="cap">{a.riskLevel}</dd></div>
      </dl>

      {isQuotation(a.after) ? (
        <section>
          <h2>{a.after.customer} <span className="muted small">tier {a.after.tier ?? 'none'} · valid till {a.after.validTill}</span></h2>
          <QuotationTable q={a.after} />
        </section>
      ) : a.after ? (
        <section><h2>Change</h2><pre className="raw">{JSON.stringify(a.after, null, 2)}</pre></section>
      ) : null}

      <ResultPanel a={a} />
      {a.status === 'pending' && mine ? (
        <section>
          <p className="muted small">Confirming creates it in ERPNext as a <strong>Draft</strong>, under your own ERPNext account. Prices are checked again first.</p>
          <DecisionForm id={a.id} />
        </section>
      ) : a.status === 'pending' && user.isAdmin ? (
        <section>
          <p className="muted small">As an Admin you can reject this request. Only {a.requester} can confirm it.</p>
          <DecisionForm id={a.id} canConfirm={false} />
        </section>
      ) : null}
    </>
  );
}
