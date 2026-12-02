'use server';

import { revalidatePath } from 'next/cache';
import { requireUser } from '../auth/current-user';
import { GovernanceError } from '../governance/client';
import { decide } from './api';

export interface DecisionState {
  error?: string;
  /** Set when the user must connect an account first; the page then shows a Connect link. */
  needsConnection?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Confirm or reject. The user is re-checked here, on the server; governance-api enforces who may decide. */
export async function decideAction(_prev: DecisionState, form: FormData): Promise<DecisionState> {
  const id = String(form.get('id') ?? '');
  const decision = form.get('decision') === 'approve' ? 'approve' : 'reject';
  const reason = String(form.get('reason') ?? '').trim();
  if (!UUID.test(id)) return { error: 'Unknown request.' };
  const user = await requireUser(`/actions/${id}`);
  if (decision === 'reject' && !reason) return { error: 'Write a short reason for rejecting.' };
  try {
    await decide(user.email, id, decision, decision === 'reject' ? reason : undefined);
  } catch (err) {
    if (!(err instanceof GovernanceError)) throw err;
    revalidatePath(`/actions/${id}`);
    if (err.code === 'not_connected') return { error: err.message, needsConnection: 'erpnext' };
    return { error: err.message };
  }
  revalidatePath('/actions');
  revalidatePath(`/actions/${id}`);
  return {};
}
