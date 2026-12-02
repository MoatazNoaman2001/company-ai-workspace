'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdmin } from '../auth/current-user';
import { GovernanceError } from '../governance/client';
import { offboardUser, revokeConnection } from './api';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CONNECTOR = /^[a-z][a-z0-9-]{1,31}$/;

/** FR-13: revoke one user's connection. The result travels as a fixed code, never as free text. */
export async function revokeConnectionAction(form: FormData): Promise<void> {
  const admin = await requireAdmin('/admin/connections');
  const user = String(form.get('user') ?? '').trim().toLowerCase();
  const connector = String(form.get('connector') ?? '');
  if (!EMAIL.test(user) || !CONNECTOR.test(connector)) redirect('/admin/connections?result=invalid');
  await revokeConnection(admin.email, user, connector);
  revalidatePath('/admin/connections');
  redirect('/admin/connections?result=revoked');
}

/** FR-14: remove every stored credential of a user (when they leave). */
export async function offboardUserAction(form: FormData): Promise<void> {
  const admin = await requireAdmin('/admin/connections');
  const user = String(form.get('user') ?? '').trim().toLowerCase();
  if (!EMAIL.test(user)) redirect('/admin/connections?result=invalid');
  let n = 0;
  try {
    n = (await offboardUser(admin.email, user)).disconnected.length;
  } catch (err) {
    if (err instanceof GovernanceError) redirect('/admin/connections?result=failed');
    throw err;
  }
  revalidatePath('/admin/connections');
  redirect(`/admin/connections?result=${n ? 'offboarded' : 'nothing'}`);
}
