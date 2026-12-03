'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin } from '../auth/current-user';
import { GovernanceError } from '../governance/client';
import { offboardUser, revokeConnection } from './api';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CONNECTOR = /^[a-z][a-z0-9-]{1,31}$/;

export interface AdminActionState { ok?: boolean; message?: string; error?: string }

/** FR-13: revoke one user's connection. Answers in place, for a toast; the table refreshes. */
export async function revokeConnectionAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  const admin = await requireAdmin('/admin/connections');
  const user = String(form.get('user') ?? '').trim().toLowerCase();
  const connector = String(form.get('connector') ?? '');
  if (!EMAIL.test(user) || !CONNECTOR.test(connector)) return { error: 'That is not a valid user or connector.' };
  try {
    await revokeConnection(admin.email, user, connector);
  } catch (err) {
    if (err instanceof GovernanceError) return { error: err.message };
    throw err;
  }
  revalidatePath('/admin/connections');
  return { ok: true, message: `${connector} revoked for ${user}` };
}

/** FR-14: remove every stored credential of a user (when they leave). */
export async function offboardUserAction(_prev: AdminActionState, form: FormData): Promise<AdminActionState> {
  const admin = await requireAdmin('/admin/connections');
  const user = String(form.get('user') ?? '').trim().toLowerCase();
  if (!EMAIL.test(user)) return { error: 'Enter a valid email address.' };
  let removed: string[];
  try {
    removed = (await offboardUser(admin.email, user)).disconnected;
  } catch (err) {
    if (err instanceof GovernanceError) return { error: err.message };
    throw err;
  }
  revalidatePath('/admin/connections');
  return { ok: true, message: removed.length ? `Removed ${removed.join(', ')} for ${user}` : `${user} had no stored connections` };
}
