import { describe, expect, it } from 'vitest';
import { allowedDiscount, pricingVersion, totals, volumeDiscount } from './pricing.js';

describe('pricing policy SAL-POL-002', () => {
  it('volume discount by line quantity (rule 2)', () => {
    expect([1, 19, 20, 49, 50, 99, 100, 500].map(volumeDiscount)).toEqual([0, 0, 3, 3, 5, 5, 8, 8]);
  });
  it('tier + volume, capped at 12% (rules 3-4)', () => {
    expect(allowedDiscount(10, 'Gold')).toBe(7);
    expect(allowedDiscount(50, 'Silver')).toBe(9);
    expect(allowedDiscount(100, 'Gold')).toBe(12); // 8 + 7 = 15, capped
    expect(allowedDiscount(100, 'Bronze')).toBe(8);
    expect(allowedDiscount(100, null)).toBe(8);
  });
  it('net, 14% VAT and total, rounded to piastres (rule 6)', () => {
    expect(totals([
      { itemCode: 'A', qty: 3, listPrice: 1000, discountPercent: 7 },
      { itemCode: 'B', qty: 20, listPrice: 333.33, discountPercent: 10 },
    ])).toEqual({ net: 8790, vat: 1230.6, total: 10020.6 }); // B's rate 299.997 rounds to 300.00 first, like ERPNext
  });
  it('pricing version: tier + unique sorted item prices', () => {
    expect(pricingVersion('Gold', [{ itemCode: 'B', listPrice: 2 }, { itemCode: 'A', listPrice: 1.5 }, { itemCode: 'B', listPrice: 2 }]))
      .toBe('tier=Gold;A=1.50,B=2.00');
  });
});
