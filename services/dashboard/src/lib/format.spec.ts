import { describe, expect, it } from 'vitest';
import { money, timeLeft } from './format';

describe('format', () => {
  it('money', () => expect(money(38167.2)).toBe('38,167.20 EGP'));
  it('timeLeft', () => {
    const now = Date.parse('2026-12-03T10:00:00Z');
    expect(timeLeft('2026-12-03T10:20:00Z', now)).toBe('in 20 min');
    expect(timeLeft('2026-12-04T09:00:00Z', now)).toBe('in 23 h');
    expect(timeLeft('2026-12-03T09:00:00Z', now)).toBe('expired');
  });
});
