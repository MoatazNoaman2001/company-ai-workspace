import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { loadConfig } from '../src/core/config.js';
import { migrate } from '../src/core/migrations.js';
import { CLOCK, DB, APP_CONFIG, USAGE_SOURCE } from '../src/core/tokens.js';
import type { Budget, UsageRecord, UsageSource } from '../src/usage/usage.source.js';
import { createTestDb } from './pglite.js';

const DASH = 'd'.repeat(40);
const ALICE = 'alice@example.com';
const BOB = 'bob@example.com';
const ADMIN = 'admin@example.com';

/** A fake LibreChat: transactions in id order, like MongoDB ObjectIds. */
class FakeLibreChat implements UsageSource {
  records: UsageRecord[] = [];
  calls = 0;
  down = false;
  add(id: number, ts: string, userEmail: string, model: string, tokenType: string, tokens: number, credits: number, context = 'message') {
    this.records.push({ id: String(id).padStart(24, '0'), ts: new Date(ts), userEmail, model, tokenType, context, tokens, credits });
  }
  async fetchAfter(afterId: string | null, limit: number) {
    this.calls += 1;
    if (this.down) throw new Error('mongo down');
    return this.records.filter((r) => !afterId || r.id > afterId).slice(0, limit);
  }
  async budgetFor(email: string): Promise<Budget | null> {
    return email === ALICE ? { credits: 1_500_000, refillAmount: 2_000_000, nextRefill: new Date('2026-12-17T00:00:00Z') } : null;
  }
  async close() {}
}

const lc = new FakeLibreChat();
let db: Awaited<ReturnType<typeof createTestDb>>;
let app: INestApplication;
let base: string;

beforeAll(async () => {
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  db = await createTestDb();
  await migrate(db);
  const cfg = loadConfig({
    DATABASE_URL: 'unused', GOV_MCP_SECRET: 'm'.repeat(40), GOV_DASHBOARD_SECRET: DASH, ADMIN_EMAILS: ADMIN,
    SWEEP_INTERVAL_MS: '0', USAGE_SYNC_INTERVAL_MS: '0', VAULT_KEYS: `1:${Buffer.alloc(32, 1).toString('base64')}`,
  });
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(APP_CONFIG).useValue(cfg)
    .overrideProvider(DB).useValue(db)
    .overrideProvider(CLOCK).useValue(() => new Date('2026-12-03T12:00:00Z'))
    .overrideProvider(USAGE_SOURCE).useValue(lc)
    .compile();
  app = moduleRef.createNestApplication({ logger: false });
  await app.listen(0);
  base = (await app.getUrl()).replace('[::1]', '127.0.0.1');

  // Alice: two replies (one Groq, one Gemini) and a chat title; Bob: one reply; one charge 40 days ago.
  lc.add(1, '2026-10-20T10:00:00Z', ALICE, 'gemini-3.5-flash', 'prompt', 100, 150);
  lc.add(2, '2026-12-01T08:00:00Z', ALICE, 'openai/gpt-oss-120b', 'prompt', 1000, 150);
  lc.add(3, '2026-12-01T08:00:01Z', ALICE, 'openai/gpt-oss-120b', 'completion', 200, 120);
  lc.add(4, '2026-12-01T08:00:02Z', ALICE, 'openai/gpt-oss-20b', 'prompt', 100, 5);
  lc.add(5, '2026-12-01T08:00:03Z', ALICE, 'openai/gpt-oss-20b', 'completion', 20, 4, 'title');
  lc.add(6, '2026-12-02T23:30:00Z', ALICE, 'gemini-3.5-flash', 'prompt', 3000, 4500);
  lc.add(7, '2026-12-02T23:30:01Z', ALICE, 'gemini-3.5-flash', 'completion', 500, 4500);
  lc.add(8, '2026-12-03T09:00:00Z', BOB, 'openai/gpt-oss-120b', 'prompt', 400, 60);
  lc.add(9, '2026-12-03T09:00:01Z', BOB, 'openai/gpt-oss-120b', 'completion', 100, 60);
});
afterAll(async () => {
  await app.close();
});

const get = (path: string, actor = ALICE) => fetch(base + path, {
  headers: { 'x-service-name': 'dashboard', 'x-service-secret': DASH, 'x-actor-email': actor },
}).then(async (r) => ({ status: r.status, body: await r.json() }));

describe('My usage (FR-16)', () => {
  it('copies from LibreChat, then shows only my own usage for the period', async () => {
    const { status, body } = await get('/v1/usage/me?days=30');
    expect(status).toBe(200);
    expect(body).toMatchObject({ days: 30, promptTokens: 4100, completionTokens: 720, replies: 2, credits: 9279, usd: 0.009279 });
    expect(body.byModel.map((m: { key: string }) => m.key)).toEqual(['gemini-3.5-flash', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b']);
    // Cairo days: 23:30 UTC on 2 Dec is 3 Dec in Cairo.
    expect(body.byDay.map((d: { day: string; credits: number }) => [d.day, d.credits])).toEqual([['2026-12-01', 279], ['2026-12-03', 9000]]);
    expect(body.budget).toEqual({ credits: 1_500_000, usd: 1.5, refillUsd: 2, nextRefill: '2026-12-17T00:00:00.000Z' });
    expect(JSON.stringify(body)).not.toContain(BOB);
  });

  it('copies each charge once, even when read many times', async () => {
    await get('/v1/usage/me');
    await get('/v1/usage/me');
    const { rows } = await db.query<{ n: string }>('SELECT count(*) AS n FROM model_usage');
    expect(Number(rows[0].n)).toBe(9);
  });

  it('still answers from the copy when LibreChat is unreachable', async () => {
    lc.down = true;
    try {
      const { status, body } = await get('/v1/usage/me');
      expect(status).toBe(200);
      expect(body.replies).toBe(2);
    } finally {
      lc.down = false;
    }
  });

  it('the copy is append-only', async () => {
    await expect(db.query(`UPDATE model_usage SET credits = 0`)).rejects.toThrow(/append-only/);
    await expect(db.query(`DELETE FROM model_usage`)).rejects.toThrow(/append-only/);
  });
});

describe('Admin spend (FR-04)', () => {
  it('per user and per model, for Admins only', async () => {
    expect((await get('/v1/admin/spend', ALICE)).status).toBe(403);
    const { body } = await get('/v1/admin/spend?days=30', ADMIN);
    expect(body).toMatchObject({ replies: 3, credits: 9399 });
    expect(body.byUser.map((u: { key: string; replies: number }) => [u.key, u.replies])).toEqual([[ALICE, 2], [BOB, 1]]);
    const all = await get('/v1/admin/spend?days=60', ADMIN);
    expect(all.body.credits).toBe(9549);
  });
});
