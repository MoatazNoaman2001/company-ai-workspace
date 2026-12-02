import 'server-only';
import { z } from 'zod';

const secret = z.string().min(32, 'must be at least 32 characters');

const schema = z.object({
  /** Public URL of this dashboard (Tailscale HTTPS), used for OAuth redirect URIs. */
  DASHBOARD_URL: z.string().url(),
  /** governance-api on the internal network. The browser never calls it. */
  GOVERNANCE_URL: z.string().url().default('http://governance-api:8080'),
  GOV_DASHBOARD_SECRET: secret,
  /** Same Google OAuth client as LibreChat; its redirect URIs must include DASHBOARD_URL/auth/callback. */
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
  /** Encrypts the session cookie. */
  SESSION_SECRET: secret,
  /** FR-01: only these email domains may sign in (comma-separated), like LibreChat's allowedDomains. */
  ALLOWED_EMAIL_DOMAINS: z.string().min(1, 'list at least one domain'),
  /** Link back to the chat. */
  LIBRECHAT_URL: z.string().url().optional(),
});

export type Env = z.infer<typeof schema> & { allowedDomains: string[] };

let cached: Env | undefined;

/** Validated once, on first use (not at build time, where the secrets are absent). */
export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(`Invalid configuration: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  }
  const allowedDomains = parsed.data.ALLOWED_EMAIL_DOMAINS.split(',').map((d) => d.trim().toLowerCase()).filter(Boolean);
  cached = { ...parsed.data, DASHBOARD_URL: parsed.data.DASHBOARD_URL.replace(/\/$/, ''), allowedDomains };
  return cached;
}
