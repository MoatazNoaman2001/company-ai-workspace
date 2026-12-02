import { z } from 'zod';

export const AUDIT_KINDS = ['tool_call', 'approval', 'connection', 'model_call', 'admin'] as const;

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const text = z.string().trim().max(200);

/** The audit page's filters, from the URL. Anything malformed is dropped rather than failing the page. */
const schema = z.object({
  actor: text.optional().catch(undefined),
  connector: text.optional().catch(undefined),
  kind: z.enum(AUDIT_KINDS).optional().catch(undefined),
  from: day.optional().catch(undefined),
  to: day.optional().catch(undefined),
});

export type AuditFilter = z.infer<typeof schema>;

export function parseAuditFilter(params: Record<string, string | string[] | undefined>): AuditFilter {
  const one = (k: string) => (typeof params[k] === 'string' && params[k] !== '' ? params[k] : undefined);
  return schema.parse({ actor: one('actor'), connector: one('connector'), kind: one('kind'), from: one('from'), to: one('to') });
}

/** governance-api query string. Days are Cairo calendar days; `to` includes the whole day. */
export function toGovernanceQuery(f: AuditFilter, extra: Record<string, string> = {}): string {
  const q = new URLSearchParams(extra);
  if (f.actor) q.set('actor', f.actor.toLowerCase());
  if (f.connector) q.set('connector', f.connector);
  if (f.kind) q.set('kind', f.kind);
  if (f.from) q.set('from', `${f.from}T00:00:00+02:00`);
  if (f.to) q.set('to', new Date(Date.parse(`${f.to}T00:00:00+02:00`) + 86_400_000).toISOString());
  return q.toString();
}

/** The same filter as dashboard URL parameters (for the CSV link). */
export function toPageQuery(f: AuditFilter): string {
  return new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]).toString();
}
