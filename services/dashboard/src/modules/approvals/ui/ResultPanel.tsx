import { Notice } from '@/shared/ui/Notice';
import type { Approval } from '../../governance/types';
import { STATUS } from '../status';

/** What happened, in plain words, with a link to the created record when there is one. */
export function ResultPanel({ a }: { a: Approval }) {
  if (a.status === 'pending') return null;
  const r = a.result ?? {};
  if (a.status === 'executed') {
    return (
      <Notice tone="ok">
        Done.{' '}
        {typeof r.quotation === 'string' ? <>Created quotation <strong>{r.quotation}</strong> (Draft) in ERPNext. </> : null}
        {typeof r.link === 'string' ? <a href={r.link} target="_blank" rel="noreferrer">Open in ERPNext</a> : null}
        {r.matchesConfirmed === false ? <> Note: ERPNext&apos;s total differs from what you confirmed; check it in ERPNext.</> : null}
      </Notice>
    );
  }
  if (a.status === 'failed') return <Notice tone="error">{STATUS.failed.explain} {a.error}</Notice>;
  if (a.status === 'rejected') return <Notice>{STATUS.rejected.explain}{a.reason ? ` Reason: ${a.reason}` : ''}</Notice>;
  return <Notice>{STATUS[a.status].explain}</Notice>;
}
