import Link from 'next/link';
import { PERIODS } from '../period';

export function PeriodPicker({ days, path }: { days: number; path: string }) {
  return (
    <nav className="segmented" aria-label="Period">
      {PERIODS.map((d) => (
        <Link key={d} href={`${path}?days=${d}`} className={d === days ? 'active' : undefined} aria-current={d === days ? 'true' : undefined}>
          {d} days
        </Link>
      ))}
    </nav>
  );
}
