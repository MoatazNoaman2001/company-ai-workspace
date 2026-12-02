'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { Notice } from '@/shared/ui/Notice';
import { decideAction, type DecisionState } from '../actions';

/**
 * Confirm / Reject. Rejecting needs a reason (FR-11). Buttons lock while the request runs.
 * `canConfirm` is false for an Admin looking at someone else's request: Admins may reject, only the requester confirms.
 */
export function DecisionForm({ id, canConfirm = true }: { id: string; canConfirm?: boolean }) {
  const [state, action, busy] = useActionState<DecisionState, FormData>(decideAction, {});
  const [rejecting, setRejecting] = useState(!canConfirm);

  return (
    <form action={action} className="decision">
      <input type="hidden" name="id" value={id} />
      {state.error ? (
        <Notice tone="error">
          {state.error}{' '}
          {state.needsConnection ? (
            <Link href={`/connections?next=${encodeURIComponent(`/actions/${id}`)}`}>Open My connections</Link>
          ) : null}
        </Notice>
      ) : null}
      {rejecting ? (
        <>
          <label htmlFor="reason">Why are you rejecting it?</label>
          <textarea id="reason" name="reason" required maxLength={1000} rows={3} autoFocus />
          <div className="buttons">
            <button type="submit" name="decision" value="reject" className="btn btn-danger" disabled={busy}>
              {busy ? 'Rejecting…' : 'Reject'}
            </button>
            {canConfirm ? <button type="button" className="btn" onClick={() => setRejecting(false)} disabled={busy}>Back</button> : null}
          </div>
        </>
      ) : (
        <div className="buttons">
          <button type="submit" name="decision" value="approve" className="btn btn-primary" disabled={busy}>
            {busy ? 'Running…' : 'Confirm and run'}
          </button>
          <button type="button" className="btn" onClick={() => setRejecting(true)} disabled={busy}>Reject…</button>
        </div>
      )}
    </form>
  );
}
