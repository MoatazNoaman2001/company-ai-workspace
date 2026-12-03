import { NavLink } from '@/shared/ui/NavLink';

export function AdminNav() {
  return (
    <nav className="subnav" aria-label="Admin">
      <NavLink href="/admin" exact>Overview</NavLink>
      <NavLink href="/admin/approvals">Approvals</NavLink>
      <NavLink href="/admin/spend">Spend</NavLink>
      <NavLink href="/admin/audit">Audit log</NavLink>
      <NavLink href="/admin/connections">Connections</NavLink>
      <NavLink href="/admin/health">Health</NavLink>
    </nav>
  );
}
