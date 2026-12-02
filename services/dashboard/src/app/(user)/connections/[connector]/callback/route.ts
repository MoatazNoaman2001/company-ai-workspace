import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { currentUser } from '@/modules/auth/current-user';
import { RETURN_COOKIE, safeReturnPath } from '@/modules/auth/session';
import { env } from '@/modules/config/env';
import { completeConnection } from '@/modules/connections/api';
import { resultCode } from '@/modules/connections/messages';
import { GovernanceError } from '@/modules/governance/client';

/** The provider (ERPNext) sends the user back here; governance-api checks the state and stores the tokens. */
export async function GET(req: NextRequest, ctx: RouteContext<'/connections/[connector]/callback'>) {
  const { connector } = await ctx.params;
  const base = env().DASHBOARD_URL;
  const user = await currentUser();
  if (!user) return NextResponse.redirect(`${base}/login?next=/connections`);
  const jar = await cookies();
  const back = safeReturnPath(jar.get(RETURN_COOKIE)?.value, '/connections');
  jar.delete(RETURN_COOKIE);

  const q = req.nextUrl.searchParams;
  const code = q.get('code');
  const state = q.get('state');
  let result = 'connected';
  if (q.get('error') || !code || !state) {
    result = q.get('error') === 'access_denied' ? 'access_denied' : 'error';
  } else {
    try {
      await completeConnection(user.email, connector, code, state);
    } catch (err) {
      result = err instanceof GovernanceError ? resultCode(err.code) : 'error';
    }
  }
  // Back to the pending action after a successful connect; otherwise show the result on My connections.
  if (result === 'connected' && back !== '/connections') return NextResponse.redirect(`${base}${back}`);
  return NextResponse.redirect(`${base}/connections?result=${result}`);
}
