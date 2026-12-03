import { dateTime } from '@/shared/format';

/** Says plainly what the cost numbers are. */
export function CostNote({ syncedAt }: { syncedAt: string | null }) {
  return (
    <p className="muted small">
      Estimated cost uses each model&apos;s list price: the same rates LibreChat&apos;s monthly budget counts
      (1,000,000 credits = $1). This demo runs on the Groq and Gemini free tiers, so the real bill is $0.
      {syncedAt ? ` Updated ${dateTime(syncedAt)}.` : ''}
    </p>
  );
}
