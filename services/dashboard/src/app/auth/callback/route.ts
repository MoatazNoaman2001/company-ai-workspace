import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { isAllowedEmail } from '@/modules/auth/allowlist';
import { finishLogin, type LoginState } from '@/modules/auth/google';
import { cookieOptions, LOGIN_COOKIE, seal, SESSION_COOKIE, SESSION_TTL_S, unseal } from '@/modules/auth/session';
import { env } from '@/modules/config/env';

/** Google sends the user back here. Verifies everything, applies the domain allowlist, opens the session. */
export async function GET(req: NextRequest) {
  const e = env();
  const jar = await cookies();
  const login = await unseal<LoginState>(jar.get(LOGIN_COOKIE)?.value, e.SESSION_SECRET, 'login');
  jar.delete(LOGIN_COOKIE);
  const to = (path: string) => NextResponse.redirect(`${e.DASHBOARD_URL}${path}`);
  if (!login || req.nextUrl.searchParams.has('error')) return to('/login?error=failed');

  let user: Awaited<ReturnType<typeof finishLogin>>;
  try {
    // Behind `tailscale serve` the request URL is the internal one; the code was issued for the public URL.
    user = await finishLogin(new URL(`${e.DASHBOARD_URL}/auth/callback${req.nextUrl.search}`), login);
  } catch {
    return to('/login?error=failed');
  }
  if (!isAllowedEmail(user.email, user.emailVerified, e.allowedDomains)) return to('/login?error=not_allowed');

  jar.set(SESSION_COOKIE, await seal({ email: user.email, name: user.name }, e.SESSION_SECRET, SESSION_TTL_S, 'session'), cookieOptions(SESSION_TTL_S));
  return to(login.next);
}
