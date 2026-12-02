import 'server-only';
import { createHash } from 'node:crypto';
import { EncryptJWT, jwtDecrypt } from 'jose';

/**
 * Sealed cookies: encrypted and authenticated (JWE, dir + A256GCM), so the browser can neither read nor forge
 * them. `__Host-` cookies are Secure, host-only and Path=/ (browsers enforce this).
 */
export { LOGIN_COOKIE, RETURN_COOKIE, SESSION_COOKIE } from './session-cookie';

export const SESSION_TTL_S = 8 * 3600;

export const cookieOptions = (maxAge: number) =>
  ({ httpOnly: true, secure: true, sameSite: 'lax' as const, path: '/', maxAge });

export interface Session {
  email: string;
  name: string;
}

const keyFrom = (secret: string) => createHash('sha256').update(`dashboard-cookie|${secret}`).digest();

export async function seal(payload: Record<string, unknown>, secret: string, ttlSeconds: number, purpose: string): Promise<string> {
  return new EncryptJWT({ ...payload, pur: purpose })
    .setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .encrypt(keyFrom(secret));
}

/** Returns null for anything invalid: tampered, expired, wrong key, or sealed for another purpose. */
export async function unseal<T>(token: string | undefined, secret: string, purpose: string): Promise<T | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtDecrypt(token, keyFrom(secret));
    if (payload.pur !== purpose) return null;
    return payload as T;
  } catch {
    return null;
  }
}

/** Only same-site paths, so a crafted ?next= cannot send the user to another site after sign-in. */
export function safeReturnPath(p: string | null | undefined, fallback = '/actions'): string {
  // Rejects protocol-relative ("//evil") and backslash tricks ("/\evil") that browsers treat as another host.
  if (!p || !p.startsWith('/') || p.startsWith('//') || p.includes('\\')) return fallback;
  return p;
}
