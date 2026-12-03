'use client';

import { RefreshCw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** Re-runs the server checks without leaving the page; the old results stay visible until the new ones arrive. */
export function RecheckButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button variant="outline" size="sm" onClick={() => start(() => router.refresh())} disabled={pending}>
      <RefreshCw className={cn(pending && 'animate-spin')} /> {pending ? 'Checking…' : 'Check again'}
    </Button>
  );
}
