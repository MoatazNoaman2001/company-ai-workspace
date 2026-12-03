import { Inject, Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import type { Config } from '../core/config.js';
import type { Db } from '../core/db.js';
import { JsonLogger } from '../core/json-logger.js';
import { APP_CONFIG, CLOCK, DB, USAGE_SOURCE, type Clock } from '../core/tokens.js';
import type { UsageSource } from './usage.source.js';

const SOURCE = 'librechat';
const BATCH = 1000;
/** LibreChat credits per USD (its balance unit). */
export const CREDITS_PER_USD = 1_000_000;
const usd = (credits: number) => Math.round((credits / CREDITS_PER_USD) * 1e6) / 1e6;

type Row = Record<string, string | number | Date | null>;

/**
 * FR-04 / FR-12: copies LibreChat's token charges into governance-api (append-only, idempotent by source id),
 * and answers spend questions from that copy. The copy runs on a timer and before each read.
 */
@Injectable()
export class UsageService implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private running?: Promise<number>;
  private readonly log = new JsonLogger();

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CLOCK) private readonly now: Clock,
    @Inject(APP_CONFIG) private readonly cfg: Config,
    @Inject(USAGE_SOURCE) private readonly source: UsageSource,
  ) {}

  onModuleInit() {
    if (this.cfg.USAGE_SYNC_INTERVAL_MS <= 0) return;
    this.timer = setInterval(() => void this.syncQuietly(), this.cfg.USAGE_SYNC_INTERVAL_MS);
  }

  async onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    await this.source.close();
  }

  /** Copies everything new. One run at a time; a second caller waits for the running one. */
  sync(): Promise<number> {
    this.running ??= this.copy().finally(() => {
      this.running = undefined;
    });
    return this.running;
  }

  /** Reads must not fail because LibreChat's database is briefly unreachable: they use what was copied. */
  async syncQuietly(): Promise<void> {
    try {
      const n = await this.sync();
      if (n) this.log.log({ event: 'usage_synced', count: n });
    } catch (err) {
      this.log.error({ event: 'usage_sync_failed', message: err instanceof Error ? err.message : String(err) });
    }
  }

  private async copy(): Promise<number> {
    const state = await this.db.query<{ last_id: string }>('SELECT last_id FROM usage_sync_state WHERE source = $1', [SOURCE]);
    let last = state.rows[0]?.last_id ?? null;
    let total = 0;
    for (;;) {
      const batch = await this.source.fetchAfter(last, BATCH);
      if (!batch.length) break;
      const lastId = batch[batch.length - 1].id;
      await this.db.tx(async (q) => {
        for (const r of batch) {
          await q.query(
            `INSERT INTO model_usage (source_id, ts, user_email, model, token_type, context, tokens, credits)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (source_id) DO NOTHING`,
            [r.id, r.ts, r.userEmail, r.model, r.tokenType, r.context, r.tokens, r.credits]);
        }
        await q.query(
          `INSERT INTO usage_sync_state (source, last_id, synced_at) VALUES ($1,$2,$3)
           ON CONFLICT (source) DO UPDATE SET last_id = $2, synced_at = $3`, [SOURCE, lastId, this.now()]);
      });
      total += batch.length;
      last = lastId;
      if (batch.length < BATCH) break;
    }
    return total;
  }

  /** My usage: totals, per model, per day, and the LibreChat budget left. */
  async forUser(email: string, days: number) {
    await this.syncQuietly();
    const since = this.since(days);
    const [totals, byModel, byDay, budget, syncedAt] = await Promise.all([
      this.totals('WHERE user_email = $1 AND ts >= $2', [email, since]),
      this.group('model', 'WHERE user_email = $1 AND ts >= $2', [email, since]),
      this.daily('WHERE user_email = $1 AND ts >= $2', [email, since]),
      this.source.budgetFor(email).catch(() => null),
      this.syncedAt(),
    ]);
    return {
      days, since, syncedAt, ...totals, byModel, byDay,
      budget: budget && {
        credits: budget.credits, usd: usd(budget.credits),
        refillUsd: budget.refillAmount === null ? null : usd(budget.refillAmount), nextRefill: budget.nextRefill,
      },
    };
  }

  /** Admin spend: totals, per user, per model, per day. */
  async overall(days: number) {
    await this.syncQuietly();
    const since = this.since(days);
    const [totals, byUser, byModel, byDay, syncedAt] = await Promise.all([
      this.totals('WHERE ts >= $1', [since]),
      this.group('user_email', 'WHERE ts >= $1', [since]),
      this.group('model', 'WHERE ts >= $1', [since]),
      this.daily('WHERE ts >= $1', [since]),
      this.syncedAt(),
    ]);
    return { days, since, syncedAt, ...totals, byUser, byModel, byDay };
  }

  private since(days: number) {
    return new Date(this.now().getTime() - days * 86_400_000);
  }

  private async syncedAt(): Promise<Date | null> {
    const { rows } = await this.db.query<{ synced_at: Date }>('SELECT synced_at FROM usage_sync_state WHERE source = $1', [SOURCE]);
    return rows[0]?.synced_at ?? null;
  }

  // Shared aggregates. A reply is one completion charge outside chat titles (LibreChat also charges for titles).
  private static readonly SUMS = `
    coalesce(sum(tokens) FILTER (WHERE token_type = 'prompt'), 0)     AS prompt_tokens,
    coalesce(sum(tokens) FILTER (WHERE token_type = 'completion'), 0) AS completion_tokens,
    coalesce(sum(credits), 0)                                          AS credits,
    count(*) FILTER (WHERE token_type = 'completion' AND coalesce(context, 'message') <> 'title') AS replies`;

  private shape(r: Row) {
    const credits = Number(r.credits);
    return {
      promptTokens: Number(r.prompt_tokens), completionTokens: Number(r.completion_tokens),
      replies: Number(r.replies), credits, usd: usd(credits),
    };
  }

  private async totals(where: string, params: unknown[]) {
    const { rows } = await this.db.query<Row>(`SELECT ${UsageService.SUMS} FROM model_usage ${where}`, params);
    return this.shape(rows[0]);
  }

  private async group(col: 'model' | 'user_email', where: string, params: unknown[]) {
    const { rows } = await this.db.query<Row>(
      `SELECT ${col} AS key, ${UsageService.SUMS} FROM model_usage ${where} GROUP BY ${col} ORDER BY sum(credits) DESC`, params);
    return rows.map((r) => ({ key: String(r.key), ...this.shape(r) }));
  }

  /** Per Cairo calendar day. */
  private async daily(where: string, params: unknown[]) {
    const { rows } = await this.db.query<Row>(
      `SELECT to_char(ts AT TIME ZONE 'Africa/Cairo', 'YYYY-MM-DD') AS day, ${UsageService.SUMS}
         FROM model_usage ${where} GROUP BY 1 ORDER BY 1`, params);
    return rows.map((r) => ({ day: String(r.day), ...this.shape(r) }));
  }
}
