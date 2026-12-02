import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, type Config } from '../config/config.module.js';
import { ErpError, type FetchFn } from '../erp/erp.client.js';

/** fetch for governance-api (overridden in tests). */
export const GOV_FETCH = Symbol('GOV_FETCH');

export interface ApprovalRequest {
  connector: 'erpnext';
  action: string;
  target: { system: 'erpnext'; type?: string; id?: string };
  summary: string;
  payload: unknown;
  after?: unknown;
}

export interface PendingApproval {
  id: string;
  status: string;
  confirmUrl?: string;
  expiresAt: string;
}

/**
 * BRD rule 6: write tools never write. They ask governance-api to queue the action; the user confirms it on
 * the dashboard, and governance-api executes it with the user's own vaulted ERPNext connection.
 */
@Injectable()
export class GovernanceService {
  constructor(
    @Inject(APP_CONFIG) private readonly cfg: Config,
    @Inject(GOV_FETCH) private readonly fetchFn: FetchFn,
  ) {}

  async requestApproval(userEmail: string, req: ApprovalRequest): Promise<PendingApproval> {
    const { GOVERNANCE_URL: url, GOV_MCP_SECRET: secret } = this.cfg;
    if (!url || !secret) throw new ErpError('upstream', 'Approvals are not set up on this server, so I cannot prepare changes.');
    let res: Response;
    try {
      res = await this.fetchFn(`${url.replace(/\/$/, '')}/v1/approvals`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-service-name': 'mcp', 'x-service-secret': secret, 'x-actor-email': userEmail },
        body: JSON.stringify(req),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new ErpError('upstream', 'The approvals service is not reachable right now. Try again later.');
    }
    const body = (await res.json().catch(() => null)) as (PendingApproval & { error?: { code: string; message: string } }) | null;
    if (res.ok && body?.id) return body;
    // A policy refusal is meant for the user, word for word.
    if (res.status === 422 && body?.error?.code === 'policy_refused') throw new ErpError('invalid', body.error.message);
    throw new ErpError('upstream', 'The approvals service could not queue this request.');
  }
}
