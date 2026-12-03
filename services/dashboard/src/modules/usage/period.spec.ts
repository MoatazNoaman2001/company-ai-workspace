import { describe, expect, it } from 'vitest';
import { compact, usd } from '@/shared/format';
import { parsePeriod, periodDays } from './period';

describe('usage period', () => {
  it('accepts only the offered periods', () => {
    expect(parsePeriod('7')).toBe(7);
    expect(parsePeriod('90')).toBe(90);
    expect(parsePeriod('3650')).toBe(30);
    expect(parsePeriod(undefined)).toBe(30);
  });
  it('lists every Cairo day of the period, oldest first', () => {
    // 23:30 UTC on 2 Dec is already 3 Dec in Cairo.
    expect(periodDays(3, new Date('2026-12-02T23:30:00Z'))).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
  });
});

describe('usage numbers', () => {
  it('usd keeps small amounts readable', () => {
    expect(usd(0.009279)).toBe('$0.0093');
    expect(usd(1.5)).toBe('$1.50');
    expect(usd(0)).toBe('$0.00');
  });
  it('compact', () => {
    expect([999, 1234, 2_500_000, 3000].map(compact)).toEqual(['999', '1.2k', '2.5M', '3k']);
  });
});
