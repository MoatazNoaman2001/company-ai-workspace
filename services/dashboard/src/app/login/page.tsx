import { redirect } from 'next/navigation';
import { currentUser } from '@/modules/auth/current-user';
import { safeReturnPath } from '@/modules/auth/session';
import { Notice } from '@/shared/ui/Notice';

export const metadata = { title: 'Sign in' };

const ERRORS: Record<string, string> = {
  not_allowed: 'This account is not allowed here. Sign in with your company account.',
  failed: 'Sign-in did not complete. Try again.',
};

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const q = await searchParams;
  const next = safeReturnPath(typeof q.next === 'string' ? q.next : undefined);
  if (await currentUser().catch(() => null)) redirect(next);
  const error = typeof q.error === 'string' ? ERRORS[q.error] : undefined;
  return (
    <main className="login">
      <div className="login-box">
        <p className="eyebrow">Company AI Workspace</p>
        <h1>Approvals</h1>
        <p className="muted">Confirm the actions the assistant prepared for you, and manage your connected accounts.</p>
        {error ? <Notice tone="error">{error}</Notice> : null}
        {q.signedOut ? <Notice>You are signed out.</Notice> : null}
        <a className="btn btn-primary btn-block" href={`/auth/login?next=${encodeURIComponent(next)}`}>Sign in with Google</a>
      </div>
    </main>
  );
}
