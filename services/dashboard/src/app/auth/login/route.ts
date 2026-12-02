import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { startLogin } from '@/modules/auth/google';
import { cookieOptions, LOGIN_COOKIE, safeReturnPath, seal } from '@/modules/auth/session';
import { env } from '@/modules/config/env';

/** Starts Google sign-in. The PKCE verifier, state and nonce stay in a sealed 10-minute cookie. */
export async function GET(req: NextRequest) {
  const { url, login } = await startLogin(safeReturnPath(req.nextUrl.searchParams.get('next')));
  (await cookies()).set(LOGIN_COOKIE, await seal({ ...login }, env().SESSION_SECRET, 600, 'login'), cookieOptions(600));
  return NextResponse.redirect(url);
}
