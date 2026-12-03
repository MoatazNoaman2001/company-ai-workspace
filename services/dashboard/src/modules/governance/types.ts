/** Shapes returned by governance-api (see governance-api approvals.service.ts `present`, connections). */
export type ApprovalStatus = 'pending' | 'approved' | 'executing' | 'executed' | 'failed' | 'rejected' | 'expired' | 'stale';

export interface QuotationPreview {
  kind: 'quotation';
  customer: string;
  tier: string | null;
  validTill: string;
  currency: string;
  vatRate: number;
  lines: { itemCode: string; itemName: string; qty: number; listPrice: number; discountPercent: number; policyMaxDiscount?: number; rate: number; net: number }[];
  /** Before discounts; absent on requests made before it was added. */
  listTotal?: number;
  discountTotal?: number;
  net: number;
  vat: number;
  total: number;
}

export interface Approval {
  id: string;
  status: ApprovalStatus;
  riskLevel: 'low' | 'medium' | 'high';
  connector: string;
  action: string;
  requester: string;
  target: { system: string; type: string | null; id: string | null };
  summary: string;
  before: unknown;
  after: QuotationPreview | Record<string, unknown> | null;
  createdAt: string;
  expiresAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
  reason: string | null;
  executedAt: string | null;
  result: Record<string, unknown> | null;
  error: string | null;
}

export interface Connection {
  connector: string;
  label: string;
  available: boolean;
  connected: boolean;
  account: string | null;
  connectedAt: string | null;
}

export interface Me {
  email: string;
  isAdmin: boolean;
}

export interface Overview {
  approvals30d: Partial<Record<ApprovalStatus, number>>;
  toolCalls7d: { connector: string; outcome: string; count: number; avgMs: number | null }[];
  activeUsers7d: number;
  vaultConnections: Record<string, number>;
  toolCallsByDay7d: { day: string; ok: number; failed: number }[];
  pendingExpiringSoon: number;
}

export interface HealthReport {
  checkedAt: string;
  checks: { name: string; role: string; ok: boolean; ms: number; detail: string }[];
}

export interface AuditEvent {
  id: string;
  ts: string;
  kind: string;
  actor_email: string;
  connector: string | null;
  tool: string | null;
  action: string | null;
  outcome: string;
  duration_ms: number | null;
  request_id: string | null;
  details: Record<string, unknown>;
}

export interface AdminConnection {
  user: string;
  connector: string;
  externalUser: string;
  scopes: string | null;
  connectedAt: string;
  refreshedAt: string | null;
  accessExpiresAt: string | null;
}

export interface UsageTotals {
  promptTokens: number;
  completionTokens: number;
  replies: number;
  credits: number;
  usd: number;
}

export interface UsageReport extends UsageTotals {
  days: number;
  since: string;
  syncedAt: string | null;
  byModel: (UsageTotals & { key: string })[];
  byDay: (UsageTotals & { day: string })[];
  byUser?: (UsageTotals & { key: string })[];
  budget?: { credits: number; usd: number; refillUsd: number | null; nextRefill: string | null } | null;
}
