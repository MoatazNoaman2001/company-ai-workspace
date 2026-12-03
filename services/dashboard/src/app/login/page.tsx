import { CircleAlert, ClipboardCheck, KeyRound, ScrollText, ShieldCheck } from 'lucide-react';
import { redirect } from 'next/navigation';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { currentUser } from '@/modules/auth/current-user';
import { safeReturnPath } from '@/modules/auth/session';

export const metadata = { title: 'Sign in' };

const ERRORS: Record<string, string> = {
  not_allowed: 'This account is not allowed here. Sign in with your company account.',
  failed: 'Sign-in did not complete. Try again.',
};

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.2-2.1 3.5-5.2 3.5-8.8Z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8l4-3.1Z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9Z" />
    </svg>
  );
}

const POINTS = [
  { icon: ClipboardCheck, text: 'Confirm or reject what the assistant prepared for you' },
  { icon: KeyRound, text: 'Connect the accounts confirmed actions run with' },
  { icon: ScrollText, text: 'See your usage, and for admins the full audit trail' },
];

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const q = await searchParams;
  const next = safeReturnPath(typeof q.next === 'string' ? q.next : undefined);
  if (await currentUser().catch(() => null)) redirect(next);
  const error = typeof q.error === 'string' ? ERRORS[q.error] : undefined;
  return (
    <main className="bg-muted/40 flex min-h-svh items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex items-center justify-center gap-2 font-semibold">
          <span className="bg-primary text-primary-foreground flex size-8 items-center justify-center rounded-lg"><ShieldCheck className="size-4" /></span>
          Company AI
        </div>
        <Card>
          <CardHeader className="text-center">
            <CardTitle className="text-xl">Sign in to Governance</CardTitle>
            <CardDescription>{next.startsWith('/actions/') ? 'Sign in to review the request the assistant prepared.' : 'Use the same Google account as the chat.'}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {error ? <Alert variant="destructive"><CircleAlert /><AlertDescription>{error}</AlertDescription></Alert> : null}
            {q.signedOut ? <Alert><AlertDescription>You are signed out.</AlertDescription></Alert> : null}
            <Button asChild variant="outline" className="w-full">
              <a href={`/auth/login?next=${encodeURIComponent(next)}`}><GoogleMark /> Continue with Google</a>
            </Button>
            <ul className="text-muted-foreground space-y-2 border-t pt-4 text-sm">
              {POINTS.map((p) => <li key={p.text} className="flex gap-2.5"><p.icon className="mt-0.5 size-4 shrink-0" />{p.text}</li>)}
            </ul>
          </CardContent>
        </Card>
        <p className="text-muted-foreground px-6 text-center text-xs">Only company accounts can sign in. The assistant never changes anything without a person confirming it.</p>
      </div>
    </main>
  );
}
