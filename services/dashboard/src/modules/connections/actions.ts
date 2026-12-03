'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { requireUser } from '../auth/current-user';
import { cookieOptions, RETURN_COOKIE, safeReturnPath } from '../auth/session';
import { GovernanceError } from '../governance/client';
import { disconnect, startConnection } from './api';

const CONNECTOR = /^[a-z][a-z0-9-]{1,31}$/;

/** Sends the browser to the provider's sign-in page. Remembers where to come back to (e.g. a pending action). */
export async function connectAction(form: FormData): Promise<void> {
  const user = await requireUser('/connections');
  const connector = String(form.get('connector') ?? '');
  if (!CONNECTOR.test(connector)) redirect('/connections?result=error');
  const next = safeReturnPath(String(form.get('next') ?? ''), '/connections');
  let url: string;
  try {
    url = await startConnection(user.email, connector);
  } catch (err) {
    if (err instanceof GovernanceError) redirect(`/connections?result=${err.code === 'not_available' ? 'not_available' : 'provider_unavailable'}`);
    throw err;
  }
  (await cookies()).set(RETURN_COOKIE, next, cookieOptions(600));
  redirect(url);
}

export interface DisconnectState { ok?: boolean; error?: string }

/** FR-13: the user disconnects their own account. Answers in place, for a toast. */
export async function disconnectAction(_prev: DisconnectState, form: FormData): Promise<DisconnectState> {
  const user = await requireUser('/connections');
  const connector = String(form.get('connector') ?? '');
  if (!CONNECTOR.test(connector)) return { error: 'Unknown connection.' };
  try {
    await disconnect(user.email, connector);
  } catch (err) {
    if (err instanceof GovernanceError) return { error: err.message };
    throw err;
  }
  revalidatePath('/connections');
  return { ok: true };
}
