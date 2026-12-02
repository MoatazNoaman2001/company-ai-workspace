'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { requireUser } from '../auth/current-user';
import { cookieOptions, RETURN_COOKIE, safeReturnPath } from '../auth/session';
import { disconnect, startConnection } from './api';

const CONNECTOR = /^[a-z][a-z0-9-]{1,31}$/;

/** Sends the browser to the provider's sign-in page. Remembers where to come back to (e.g. a pending action). */
export async function connectAction(form: FormData): Promise<void> {
  const user = await requireUser('/connections');
  const connector = String(form.get('connector') ?? '');
  if (!CONNECTOR.test(connector)) redirect('/connections?result=error');
  const next = safeReturnPath(String(form.get('next') ?? ''), '/connections');
  const url = await startConnection(user.email, connector);
  (await cookies()).set(RETURN_COOKIE, next, cookieOptions(600));
  redirect(url);
}

export async function disconnectAction(form: FormData): Promise<void> {
  const user = await requireUser('/connections');
  const connector = String(form.get('connector') ?? '');
  if (!CONNECTOR.test(connector)) redirect('/connections?result=error');
  await disconnect(user.email, connector);
  redirect('/connections?result=disconnected');
}
