import type { ReactNode } from 'react';
import { signOutAction } from '@/modules/auth/actions';
import { requireUser } from '@/modules/auth/current-user';
import { env } from '@/modules/config/env';
import { NavLink } from '@/shared/ui/NavLink';

/** User area (FR-16). Each page also checks the user itself; this layout only draws the frame. */
export default async function UserLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const chat = env().LIBRECHAT_URL;
  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">Company AI <span className="muted">· Approvals</span></div>
        <nav>
          <NavLink href="/actions">My pending actions</NavLink>
          <NavLink href="/connections">My connections</NavLink>
          <NavLink href="/usage">My usage</NavLink>
          {user.isAdmin ? <NavLink href="/admin">Admin</NavLink> : null}
          {chat ? <a className="nav-link" href={chat}>Chat ↗</a> : null}
        </nav>
        <form action={signOutAction} className="who">
          <span className="muted small" title={user.email}>{user.name || user.email}{user.isAdmin ? ' · Admin' : ''}</span>
          <button className="btn btn-quiet" type="submit">Sign out</button>
        </form>
      </header>
      <main className="content">{children}</main>
    </div>
  );
}
