import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

/** Same shape as the request page: header, document on the left, decision and timeline on the right. */
export default function Loading() {
  return (
    <div className="space-y-6" aria-busy>
      <div className="space-y-2">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-7 w-80 max-w-full" />
        <div className="flex gap-2"><Skeleton className="h-5 w-28 rounded-full" /><Skeleton className="h-5 w-20 rounded-full" /><Skeleton className="h-5 w-28" /></div>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-3">
        <Card className="gap-0 py-0 lg:col-span-2">
          <div className="grid gap-6 border-b p-6 sm:grid-cols-3">
            <div className="space-y-2"><Skeleton className="h-3 w-24" /><Skeleton className="h-5 w-48" /><Skeleton className="h-5 w-20 rounded-full" /></div>
            <div className="grid grid-cols-2 gap-3 sm:col-span-2">
              {Array.from({ length: 4 }, (_, i) => <div key={i} className="space-y-1.5"><Skeleton className="h-3 w-16" /><Skeleton className="h-4 w-28" /></div>)}
            </div>
          </div>
          <div className="space-y-4 p-6">
            {Array.from({ length: 3 }, (_, i) => <div key={i} className="flex gap-4"><Skeleton className="h-4 flex-[2]" /><Skeleton className="h-4 flex-1" /><Skeleton className="h-4 flex-1" /><Skeleton className="h-4 flex-1" /></div>)}
          </div>
          <div className="flex justify-end border-t p-6"><div className="w-full max-w-xs space-y-2">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-4 w-full" />)}<Skeleton className="mt-3 h-6 w-full" /></div></div>
        </Card>
        <div className="space-y-6">
          <Card><CardHeader className="space-y-2"><Skeleton className="h-5 w-32" /><Skeleton className="h-3 w-24" /></CardHeader><CardContent className="space-y-2"><Skeleton className="h-3 w-full" /><Skeleton className="h-3 w-5/6" /><Skeleton className="mt-3 h-9 w-full" /><Skeleton className="h-9 w-full" /></CardContent></Card>
          <Card><CardHeader><Skeleton className="h-4 w-20" /></CardHeader><CardContent className="space-y-4">{Array.from({ length: 3 }, (_, i) => <div key={i} className="flex gap-3"><Skeleton className="size-8 rounded-full" /><div className="flex-1 space-y-1.5"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>)}</CardContent></Card>
        </div>
      </div>
    </div>
  );
}
