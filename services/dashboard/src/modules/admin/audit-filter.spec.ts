import { describe, expect, it } from 'vitest';
import { parseAuditFilter, toGovernanceQuery, toPageQuery } from './audit-filter';

describe('audit filter', () => {
  it('reads the URL and drops malformed values instead of failing', () => {
    expect(parseAuditFilter({ actor: 'A@Gmail.com', kind: 'tool_call', from: '2026-12-01', to: 'yesterday', connector: '' }))
      .toEqual({ actor: 'A@Gmail.com', kind: 'tool_call', from: '2026-12-01', to: undefined, connector: undefined });
    expect(parseAuditFilter({ kind: 'DROP TABLE' }).kind).toBeUndefined();
  });

  it('builds the governance query: Cairo days, `to` includes the whole day', () => {
    const q = new URLSearchParams(toGovernanceQuery({ actor: 'A@Gmail.com', from: '2026-12-01', to: '2026-12-02' }, { limit: '200' }));
    expect(q.get('actor')).toBe('a@gmail.com');
    expect(q.get('from')).toBe('2026-12-01T00:00:00+02:00');
    expect(q.get('to')).toBe('2026-12-02T22:00:00.000Z'); // 2026-12-03 00:00 Cairo
    expect(q.get('limit')).toBe('200');
  });

  it('keeps the same filter for the CSV link', () => {
    expect(toPageQuery({ kind: 'approval', actor: undefined, from: '2026-12-01' })).toBe('kind=approval&from=2026-12-01');
  });
});
