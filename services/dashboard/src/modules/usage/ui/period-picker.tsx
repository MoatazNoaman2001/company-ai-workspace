'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import { Spinner } from '@/components/ui/spinner';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { PERIODS } from '../period';

/** 7 / 30 / 90 days. Changing it keeps the page on screen (dimmed spinner) while the new data streams in. */
export function PeriodPicker({ days }: { days: number }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center gap-2">
      {pending ? <Spinner className="text-muted-foreground size-4" /> : null}
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        value={String(days)}
        onValueChange={(v) => {
          if (!v) return;
          const q = new URLSearchParams(params);
          q.set('days', v);
          start(() => router.push(`${path}?${q}`, { scroll: false }));
        }}
        aria-label="Period"
      >
        {PERIODS.map((d) => <ToggleGroupItem key={d} value={String(d)} className="px-3">{d} days</ToggleGroupItem>)}
      </ToggleGroup>
    </div>
  );
}
