/** The periods a usage page offers. Anything else in the URL falls back to 30 days. */
export const PERIODS = [7, 30, 90] as const;

export const parsePeriod = (v: unknown): number => ((PERIODS as readonly number[]).includes(Number(v)) ? Number(v) : 30);

/** Every Cairo calendar day of the period, oldest first, so days without use still get a slot. */
export function periodDays(days: number, now = new Date()): string[] {
  const out: string[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    out.push(new Date(now.getTime() - i * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' }));
  }
  return out;
}
