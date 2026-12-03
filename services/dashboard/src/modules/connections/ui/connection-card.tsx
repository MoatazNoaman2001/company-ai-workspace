'use client';

import { Boxes, Check, CircleCheck, CircleDashed, CircleSlash, Info, Link2, Unlink } from 'lucide-react';
import { useActionState, useEffect, useRef } from 'react';
import { useFormStatus } from 'react-dom';
import { toast } from 'sonner';
import { ToneBadge } from '@/components/app/status-badge';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { dateTime, timeAgo } from '@/lib/format';
import type { Connection } from '../../governance/types';
import { connectAction, disconnectAction, type DisconnectState } from '../actions';
import { CONNECTOR_INFO } from '../messages';

function ConnectButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <Button type="submit" disabled={pending}>{pending ? <Spinner /> : <Link2 />} {pending ? 'Opening sign-in…' : `Connect ${label}`}</Button>;
}

export function ConnectionCard({ c, next, userEmail }: { c: Connection; next?: string; userEmail: string }) {
  const info = CONNECTOR_INFO[c.connector];
  const [state, disconnect, busy] = useActionState<DisconnectState, FormData>(disconnectAction, {});
  const shown = useRef<DisconnectState | null>(null);
  useEffect(() => {
    if (state === shown.current || (!state.ok && !state.error)) return;
    shown.current = state;
    if (state.ok) toast.success(`${c.label} disconnected`, { description: 'The stored sign-in was deleted and revoked.' });
    else toast.error('Not disconnected', { description: state.error });
  }, [state, c.label]);

  const otherAccount = c.connected && c.account && c.account.toLowerCase() !== userEmail.toLowerCase();
  return (
    <Card className={c.connected ? 'border-success/30' : undefined}>
      <CardHeader className="flex flex-row items-start gap-4 space-y-0">
        <div className="bg-muted flex size-11 shrink-0 items-center justify-center rounded-xl border"><Boxes className="size-5" aria-hidden /></div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="text-base">{info?.title ?? c.label}</CardTitle>
            {c.connected ? <ToneBadge tone="ok"><CircleCheck className="size-3.5" /> Connected</ToneBadge>
              : c.available ? <ToneBadge tone="muted"><CircleDashed className="size-3.5" /> Not connected</ToneBadge>
              : <ToneBadge tone="bad"><CircleSlash className="size-3.5" /> Not set up</ToneBadge>}
          </div>
          <CardDescription>{info?.summary}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {c.connected ? (
          <dl className="bg-muted/40 grid grid-cols-2 gap-3 rounded-lg border p-3">
            <div className="min-w-0"><dt className="text-muted-foreground text-xs">Signed in as</dt><dd className="truncate font-medium">{c.account}</dd></div>
            <div><dt className="text-muted-foreground text-xs">Connected</dt><dd className="font-medium" title={dateTime(c.connectedAt)}>{c.connectedAt ? timeAgo(c.connectedAt) : ''}</dd></div>
            {otherAccount ? (
              <p className="text-warning col-span-2 flex gap-1.5 text-xs"><Info className="mt-0.5 size-3.5 shrink-0" />This is not your own account ({userEmail}). Allowed on the demo server only.</p>
            ) : null}
          </dl>
        ) : null}
        {info ? (
          <ul className="text-muted-foreground space-y-1.5">
            {info.can.map((x) => <li key={x} className="flex gap-2"><Check className="text-success mt-0.5 size-4 shrink-0" />{x}</li>)}
          </ul>
        ) : null}
        {info ? <p className="text-muted-foreground text-xs">{info.note}</p> : null}
      </CardContent>
      <CardFooter>
        {c.connected ? (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" disabled={busy}>{busy ? <Spinner /> : <Unlink />} Disconnect</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Disconnect {c.label}?</AlertDialogTitle>
                <AlertDialogDescription>
                  The stored sign-in is deleted now and revoked in {c.label}. Requests waiting for you can&apos;t run until you connect again.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep connected</AlertDialogCancel>
                <form action={disconnect}>
                  <input type="hidden" name="connector" value={c.connector} />
                  <AlertDialogAction type="submit" className="bg-destructive text-white hover:bg-destructive/90">Disconnect</AlertDialogAction>
                </form>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : c.available ? (
          <form action={connectAction}>
            <input type="hidden" name="connector" value={c.connector} />
            <input type="hidden" name="next" value={next ?? '/connections'} />
            <ConnectButton label={c.label} />
          </form>
        ) : (
          <p className="text-muted-foreground text-xs">An administrator has to register this connection on the server first.</p>
        )}
      </CardFooter>
    </Card>
  );
}
