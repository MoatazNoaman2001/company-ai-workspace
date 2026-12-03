import { MongoClient, ObjectId, type Db as MongoDb } from 'mongodb';

/** One LibreChat token charge (a prompt or a completion), with the user resolved to an email. */
export interface UsageRecord {
  id: string;
  ts: Date;
  userEmail: string;
  model: string;
  tokenType: string;
  context: string | null;
  tokens: number;
  credits: number;
}

export interface Budget {
  credits: number;
  refillAmount: number | null;
  nextRefill: Date | null;
}

/** Read-only view of LibreChat's usage data. */
export interface UsageSource {
  /** Records with an id greater than `afterId`, oldest first. */
  fetchAfter(afterId: string | null, limit: number): Promise<UsageRecord[]>;
  /** The user's remaining LibreChat budget (FR-04), or null if they have none yet. */
  budgetFor(email: string): Promise<Budget | null>;
  close(): Promise<void>;
}

interface TxDoc { _id: ObjectId; user: ObjectId; model?: string; tokenType?: string; context?: string; rawAmount?: number; tokenValue?: number; createdAt?: Date }
interface BalanceDoc { tokenCredits?: number; refillAmount?: number; lastRefill?: Date; refillIntervalValue?: number; refillIntervalUnit?: string; autoRefillEnabled?: boolean }

const UNIT_MS: Record<string, number> = { seconds: 1e3, minutes: 6e4, hours: 36e5, days: 864e5, weeks: 6048e5, months: 2592e6 };

/**
 * LibreChat v0.8.8 collections: `transactions` (rawAmount and tokenValue are negative for charges),
 * `users` (email), `balances` (tokenCredits, refill settings). Only find() is used.
 */
export class MongoUsageSource implements UsageSource {
  private client?: MongoClient;
  private db?: Promise<MongoDb>;
  private readonly emails = new Map<string, string>();

  constructor(private readonly uri: string) {}

  private conn(): Promise<MongoDb> {
    this.db ??= (async () => {
      this.client = new MongoClient(this.uri, { serverSelectionTimeoutMS: 5000, readPreference: 'secondaryPreferred' });
      await this.client.connect();
      return this.client.db();
    })().catch((err) => {
      this.db = undefined;
      throw err;
    });
    return this.db;
  }

  private async emailOf(db: MongoDb, ids: ObjectId[]): Promise<Map<string, string>> {
    const missing = [...new Set(ids.map(String))].filter((id) => !this.emails.has(id));
    if (missing.length) {
      const users = await db.collection<{ _id: ObjectId; email?: string }>('users')
        .find({ _id: { $in: missing.map((id) => new ObjectId(id)) } }, { projection: { email: 1 } }).toArray();
      for (const u of users) if (u.email) this.emails.set(String(u._id), u.email.toLowerCase());
    }
    return this.emails;
  }

  async fetchAfter(afterId: string | null, limit: number): Promise<UsageRecord[]> {
    const db = await this.conn();
    const docs = await db.collection<TxDoc>('transactions')
      // Only charges for prompts and completions; refills and other credit movements are not usage.
      .find({ ...(afterId ? { _id: { $gt: new ObjectId(afterId) } } : {}), tokenType: { $in: ['prompt', 'completion'] } },
        { projection: { user: 1, model: 1, tokenType: 1, context: 1, rawAmount: 1, tokenValue: 1, createdAt: 1 } })
      .sort({ _id: 1 }).limit(limit).toArray();
    const emails = await this.emailOf(db, docs.map((d) => d.user));
    return docs.map((d) => ({
      id: String(d._id),
      ts: d.createdAt ?? d._id.getTimestamp(),
      userEmail: emails.get(String(d.user)) ?? `unknown:${String(d.user)}`,
      model: d.model ?? 'unknown',
      tokenType: d.tokenType ?? 'unknown',
      context: d.context ?? null,
      tokens: Math.abs(d.rawAmount ?? 0),
      // Charges are negative; refunds and top-ups (positive) are not spend.
      credits: Math.max(0, -(d.tokenValue ?? 0)),
    }));
  }

  async budgetFor(email: string): Promise<Budget | null> {
    const db = await this.conn();
    const user = await db.collection<{ _id: ObjectId }>('users').findOne({ email }, { projection: { _id: 1 } });
    if (!user) return null;
    const b = await db.collection<BalanceDoc & { user: ObjectId }>('balances').findOne({ user: user._id });
    if (!b) return null;
    const step = (b.refillIntervalValue ?? 0) * (UNIT_MS[b.refillIntervalUnit ?? ''] ?? 0);
    return {
      credits: b.tokenCredits ?? 0,
      refillAmount: b.autoRefillEnabled ? (b.refillAmount ?? null) : null,
      nextRefill: b.autoRefillEnabled && b.lastRefill && step ? new Date(b.lastRefill.getTime() + step) : null,
    };
  }

  async close(): Promise<void> {
    await this.client?.close();
  }
}
