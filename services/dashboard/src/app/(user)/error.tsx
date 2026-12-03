'use client';

import { RefreshCw, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <Empty className="bg-card border">
      <EmptyHeader>
        <EmptyMedia variant="icon"><TriangleAlert /></EmptyMedia>
        <EmptyTitle>This page could not load</EmptyTitle>
        <EmptyDescription>The governance service may be restarting. Your data is safe; try again in a moment.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent><Button variant="outline" onClick={reset}><RefreshCw /> Try again</Button></EmptyContent>
    </Empty>
  );
}
