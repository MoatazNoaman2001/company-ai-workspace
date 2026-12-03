import { Info } from 'lucide-react';
import { dateTime } from '@/lib/format';

/** Says plainly what the cost numbers are. */
export function CostNote({ syncedAt }: { syncedAt: string | null }) {
  return (
    <p className="text-muted-foreground flex items-start gap-2 text-xs">
      <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <span>
        Estimated cost uses each model&apos;s list price, the same rates LibreChat&apos;s monthly budget counts (1,000,000 credits = $1).
        This demo runs on the Groq and Gemini free tiers, so the real bill is $0. A reply is one answer; chat titles are counted in cost but not as replies.
        {syncedAt ? ` Updated ${dateTime(syncedAt)}.` : ''}
      </span>
    </p>
  );
}
