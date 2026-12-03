'use client';

import { useEffect, useState } from 'react';
import { timeLeft } from '@/lib/format';
import { cn } from '@/lib/utils';

/** Time left until `iso`, updated every 30 s; turns amber in the last 2 hours. */
export function Countdown({ iso, className }: { iso: string; className?: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const ms = new Date(iso).getTime() - now;
  return (
    <time dateTime={iso} suppressHydrationWarning className={cn('tabular', ms < 2 * 3600_000 && 'text-warning font-medium', ms <= 0 && 'text-destructive', className)}>
      {ms <= 0 ? 'expired' : `expires ${timeLeft(iso, now)}`}
    </time>
  );
}
