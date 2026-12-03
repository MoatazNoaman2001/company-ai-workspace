'use client';

import { KeyRound, Unlink, UserMinus } from 'lucide-react';
import { useActionState, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Pager, SearchInput, TableFrame, useTable } from '@/components/app/data-table';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { dateTime, timeAgo } from '@/lib/format';
import type { AdminConnection } from '../../governance/types';
import { offboardUserAction, revokeConnectionAction, type AdminActionState } from '../actions';

/** Toast once per new result. */
function useResultToast(state: AdminActionState, onOk?: () => void) {
  const shown = useRef<AdminActionState | null>(null);
  useEffect(() => {
    if (state === shown.current || (!state.ok && !state.error)) return;
    shown.current = state;
    if (state.ok) { toast.success(state.message ?? 'Done'); onOk?.(); }
    else toast.error('Not done', { description: state.error });
  }, [state, onOk]);
}

function RevokeButton({ c }: { c: AdminConnection }) {
  const [state, action, busy] = useActionState<AdminActionState, FormData>(revokeConnectionAction, {});
  useResultToast(state);
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="sm" disabled={busy}>{busy ? <Spinner /> : <Unlink />} Revoke</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Revoke {c.connector} for {c.user}?</AlertDialogTitle>
          <AlertDialogDescription>
            The stored sign-in is deleted now and revoked in {c.connector}. Their waiting requests can&apos;t run until they connect again. This is recorded in the audit log under your name.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <form action={action}>
            <input type="hidden" name="user" value={c.user} />
            <input type="hidden" name="connector" value={c.connector} />
            <AlertDialogAction type="submit" className="bg-destructive hover:bg-destructive/90 text-white">Revoke</AlertDialogAction>
          </form>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function VaultConnectionsTable({ items }: { items: AdminConnection[] }) {
  const t = useTable(items, {
    text: (c) => `${c.user} ${c.connector} ${c.externalUser}`,
    sorters: { user: (c) => c.user, connected: (c) => c.connectedAt },
    initialSort: { key: 'user', dir: 'asc' },
    pageSize: 20,
  });
  if (!items.length) {
    return (
      <Empty className="bg-card border">
        <EmptyHeader>
          <EmptyMedia variant="icon"><KeyRound /></EmptyMedia>
          <EmptyTitle>No stored connections</EmptyTitle>
          <EmptyDescription>Nobody has connected an account for approved actions yet. People connect from their Connections page.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  return (
    <TableFrame
      toolbar={<><p className="text-muted-foreground text-sm">{items.length} stored {items.length === 1 ? 'connection' : 'connections'}</p><SearchInput value={t.query} onChange={t.setQuery} placeholder="Search user or account…" /></>}
      footer={<Pager page={t.page} pages={t.pages} size={t.size} total={t.total} onPage={t.setPage} />}
    >
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/40 hover:bg-muted/40">
            <TableHead>User</TableHead><TableHead>Connector</TableHead><TableHead>Signed in as</TableHead>
            <TableHead>Connected</TableHead><TableHead>Token refreshed</TableHead><TableHead className="text-right" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {t.rows.map((c) => {
            const other = c.externalUser.toLowerCase() !== c.user;
            return (
              <TableRow key={`${c.user}|${c.connector}`}>
                <TableCell className="font-medium">{c.user}</TableCell>
                <TableCell><Badge variant="secondary" className="font-normal">{c.connector}</Badge></TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-2">
                    <span>{c.externalUser}</span>
                    {other ? <Badge variant="outline" className="bg-warning-soft text-warning border-transparent font-normal">different account</Badge> : null}
                  </div>
                </TableCell>
                <TableCell className="text-muted-foreground whitespace-nowrap" title={dateTime(c.connectedAt)}>{timeAgo(c.connectedAt)}</TableCell>
                <TableCell className="text-muted-foreground whitespace-nowrap" title={dateTime(c.refreshedAt)}>{c.refreshedAt ? timeAgo(c.refreshedAt) : 'not yet'}</TableCell>
                <TableCell className="text-right"><RevokeButton c={c} /></TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableFrame>
  );
}

/** FR-14: when someone leaves, remove all their stored connections at once. */
export function OffboardCard() {
  const [email, setEmail] = useState('');
  const [state, action, busy] = useActionState<AdminActionState, FormData>(offboardUserAction, {});
  useResultToast(state, () => setEmail(''));
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><UserMinus className="text-muted-foreground size-4" /> Offboard a user</CardTitle>
        <CardDescription>When someone leaves: deletes every stored connection of that user and revokes it at the provider (FR-14). Also remove them from Google or Entra so they can&apos;t sign in.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="offboard-email" className="text-xs">User email</Label>
            <Input id="offboard-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" className="h-9" />
          </div>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" className="h-9" disabled={!valid || busy}>{busy ? <Spinner /> : <UserMinus />} Remove all connections</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Remove all connections of {email}?</AlertDialogTitle>
                <AlertDialogDescription>Every stored sign-in of this user is deleted now and revoked at each provider. This cannot be undone; they would have to connect again.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <form action={action}>
                  <input type="hidden" name="user" value={email} />
                  <AlertDialogAction type="submit" className="bg-destructive hover:bg-destructive/90 text-white">Remove all</AlertDialogAction>
                </form>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </CardContent>
    </Card>
  );
}
