import 'server-only';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { env } from '../config/env';
import { gov } from '../governance/client';
import type { Me } from '../governance/types';
import { SESSION_COOKIE, unseal, type Session } from './session';

export interface User extends Session, Me {}

/** The signed-in user for this request, or null. Admin status comes from governance-api (one source of truth). */
export const currentUser = cache(async (): Promise<User | null> => {
  const session = await unseal<Session>((await cookies()).get(SESSION_COOKIE)?.value, env().SESSION_SECRET, 'session');
  if (!session) return null;
  const me = await gov<Me>(session.email, 'GET', '/v1/me');
  return { ...session, ...me };
});

/** Every page and server action calls this: the check runs on the server for each request (FR-16). */
export async function requireUser(returnTo = '/actions'): Promise<User> {
  const user = await currentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(returnTo)}`);
  return user;
}

/**
 * Admin area (FR-16): the role is checked on the server for every page and action. Non-admins get a plain 404,
 * so the admin area does not reveal that it exists. governance-api checks the role again on each call.
 */
export async function requireAdmin(returnTo = '/admin'): Promise<User> {
  const user = await requireUser(returnTo);
  if (!user.isAdmin) notFound();
  return user;
}
