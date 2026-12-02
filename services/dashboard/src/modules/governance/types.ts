/** Shapes returned by governance-api (see governance-api approvals.service.ts `present`, connections). */
export type ApprovalStatus = 'pending' | 'approved' | 'executing' | 'executed' | 'failed' | 'rejected' | 'expired' | 'stale';

export interface QuotationPreview {
  kind: 'quotation';
  customer: string;
  tier: string | null;
  validTill: string;
  currency: string;
  vatRate: number;
  lines: { itemCode: string; itemName: string; qty: number; listPrice: number; discountPercent: number; rate: number; net: number }[];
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
