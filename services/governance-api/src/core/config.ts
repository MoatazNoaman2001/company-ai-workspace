import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { KeyRing } from '../vault/key-ring.js';

const secret = z.string().min(32, 'must be at least 32 characters');

const schema = z.object({
  PORT: z.coerce.number().int().default(8080),
  DATABASE_URL: z.string().min(1),
  /** Secret MCP connectors send when calling governance-api. */
  GOV_MCP_SECRET: secret,
  /** Secret the governance dashboard sends when calling governance-api. */
  GOV_DASHBOARD_SECRET: secret,
  /** FR-11 MVP: largest amount a requester may self-confirm (company currency). */
  MVP_SELF_CONFIRM_LIMIT: z.coerce.number().positive().default(50_000),
  APPROVAL_TTL_HOURS: z.coerce.number().positive().default(24),
  /** How often overdue pending requests are marked expired (0 disables the timer; reads still expire). */
  SWEEP_INTERVAL_MS: z.coerce.number().int().min(0).default(300_000),
  /** Comma-separated admin emails until role sync (FR-02) feeds governance-api. */
  ADMIN_EMAILS: z.string().default(''),
  /** Base URL of the governance dashboard, used for confirm links. */
  DASHBOARD_URL: z.string().url().optional(),

  // FR-17 token vault. Keys: one per line, "<version>:<base64 of 32 random bytes>"; the highest version encrypts.
  /** File with the vault keys (a Docker secret, never in the database or git). */
  VAULT_KEYS_FILE: z.string().default('/run/secrets/vault_keys'),
  /** The keys inline instead of a file (tests only). */
  VAULT_KEYS: z.string().optional(),

  // ERPNext as an OAuth provider for the vault (D13). Without client id/secret the connector is "not available".
  ERP_URL: z.string().url().default('http://erpnext:8080'),
  /** Browser-facing ERPNext URL, for the sign-in page. */
  ERP_PUBLIC_URL: z.string().url().optional(),
  GOV_ERP_CLIENT_ID: z.string().optional(),
  GOV_ERP_CLIENT_SECRET: z.string().optional(),
  /** D12 identity rule: the ERPNext account must be the user's own email. `false` only on the demo server. */
  /** Quotations (erpnext/create_quotation): VAT account and selling price list in ERPNext. */
  ERP_VAT_ACCOUNT: z.string().default('VAT 14% - DPV'),
  ERP_PRICE_LIST: z.string().default('Standard Selling'),
  /** Internal service URLs checked by the admin health page. */
  MCP_GOOGLE_URL: z.string().url().default('http://mcp-google:8080'),
  MCP_ERPNEXT_URL: z.string().url().default('http://mcp-erpnext:8080'),
  LIBRECHAT_INTERNAL_URL: z.string().url().default('http://api:3080'),
  /** FR-04/FR-12: LibreChat's MongoDB, read for token usage and budgets (read only; never written). */
  LIBRECHAT_MONGO_URI: z.string().default('mongodb://mongodb:27017/LibreChat'),
  /** How often usage is copied from LibreChat (0 disables the timer). */
  USAGE_SYNC_INTERVAL_MS: z.coerce.number().int().min(0).default(60_000),
  ERP_REQUIRE_MATCHING_EMAIL: z.enum(['true', 'false']).default('true').transform((v) => v === 'true'),
});

export type Config = z.infer<typeof schema> & { adminEmails: Set<string>; vaultKeys: KeyRing };

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid configuration: ${problems}`);
  }
  const adminEmails = new Set(parsed.data.ADMIN_EMAILS.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));
  let keysText = parsed.data.VAULT_KEYS;
  if (keysText === undefined) {
    try {
      keysText = readFileSync(parsed.data.VAULT_KEYS_FILE, 'utf8');
    } catch {
      throw new Error(`Invalid configuration: vault keys file ${parsed.data.VAULT_KEYS_FILE} is missing or unreadable`);
    }
  }
  const vaultKeys = KeyRing.parse(keysText);
  return { ...parsed.data, adminEmails, vaultKeys, VAULT_KEYS: undefined };
}
