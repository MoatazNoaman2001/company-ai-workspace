import { CircleCheck, CircleX, ExternalLink, Info } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import type { Approval } from '../../governance/types';
import { STATUS } from '../status';

/** The outcome in plain words, with a link to the created record when there is one. Nothing for pending. */
export function ResultCallout({ a }: { a: Approval }) {
  if (a.status === 'pending') return null;
  const r = a.result ?? {};
  if (a.status === 'executed') {
    const q = typeof r.quotation === 'string' ? r.quotation : null;
    return (
      <Alert className="border-success/30 bg-success-soft/60">
        <CircleCheck className="text-success" />
        <AlertTitle>{q ? `Quotation ${q} created in ERPNext` : 'Done'}</AlertTitle>
        <AlertDescription>
          <p>It is a Draft under {a.requester}&apos;s ERPNext account{r.matchesConfirmed === false ? '. ERPNext’s total differs from what was confirmed — check it there.' : ', with exactly the confirmed lines and totals.'}</p>
          {typeof r.link === 'string' ? (
            <Button asChild size="sm" variant="outline" className="mt-2"><a href={r.link} target="_blank" rel="noreferrer">Open in ERPNext <ExternalLink /></a></Button>
          ) : null}
        </AlertDescription>
      </Alert>
    );
  }
  if (a.status === 'failed') {
    return (
      <Alert variant="destructive">
        <CircleX />
        <AlertTitle>Failed</AlertTitle>
        <AlertDescription>{STATUS.failed.explain}{a.error ? ` ${a.error}` : ''}</AlertDescription>
      </Alert>
    );
  }
  return (
    <Alert>
      <Info />
      <AlertTitle>{STATUS[a.status].label}</AlertTitle>
      <AlertDescription>{a.status === 'rejected' && a.reason ? `Rejected: “${a.reason}”. Nothing was changed.` : STATUS[a.status].explain}</AlertDescription>
    </Alert>
  );
}
