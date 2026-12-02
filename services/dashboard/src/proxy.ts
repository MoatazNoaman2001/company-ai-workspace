import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE } from '@/modules/auth/session-cookie';

/**
 * Fast path only: no session cookie -> sign-in page, remembering where the user wanted to go (e.g. a confirm
 * link from the chat). The real check (decrypting the cookie) happens on the server in every page and action.
 */
export function proxy(req: NextRequest) {
  if (req.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  // Public base URL: behind `tailscale serve` the request's own host is the container's.
  const base = (process.env.DASHBOARD_URL ?? req.nextUrl.origin).replace(/\/$/, '');
  return NextResponse.redirect(`${base}/login?next=${encodeURIComponent(req.nextUrl.pathname + req.nextUrl.search)}`);
}

export const config = {
  matcher: ['/((?!login|auth/|health|_next/|favicon.ico).*)'],
};
