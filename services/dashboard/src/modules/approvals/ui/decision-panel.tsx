'use client';

import { Check, CircleAlert, Link2, ShieldCheck, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useActionState, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Countdown } from '@/components/app/countdown';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { money } from '@/lib/format';
import { decideAction, type DecisionState } from '../actions';

/**
 * Confirm or reject, each behind a dialog that says exactly what will happen. The result is announced with a
 * toast and the page refreshes in place. `canConfirm` is false for an Admin viewing someone else's request.
 */
export function DecisionPanel({ id, total, expiresAt, canConfirm, requester }: {
  id: string; total: number | null; expiresAt: string; canConfirm: boolean; requester: string;
}) {
  const router = useRouter();
  const [state, action, busy] = useActionState<DecisionState, FormData>(decideAction, {});
  const [rejectOpen, setRejectOpen] = useState(false);
  const shown = useRef<DecisionState | null>(null);

  useEffect(() => {
    if (state === shown.current || (!state.ok && !state.error)) return;
    shown.current = state;
    if (state.ok) {
      setRejectOpen(false);
      if (state.status === 'executed') toast.success(state.created ? `Quotation ${state.created} created in ERPNext` : 'Done', { description: 'It is a Draft under your ERPNext account.' });
      else if (state.status === 'rejected') toast('Request rejected', { description: 'Nothing was changed.' });
      else toast.success('Confirmed');
      router.refresh();
    } else if (state.error && !state.needsConnection) {
      toast.error('Not done', { description: state.error });
      // The request may have moved on (failed, stale, expired): show its new state.
      router.refresh();
    }
  }, [state, router]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><ShieldCheck className="text-muted-foreground size-4" /> Your decision</CardTitle>
        <CardDescription><Countdown iso={expiresAt} /></CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {state.needsConnection ? (
          <Alert>
            <Link2 />
            <AlertTitle>Connect ERPNext first</AlertTitle>
            <AlertDescription>
              <p>Confirmed actions run with your own ERPNext account. Connect it once; you come straight back here.</p>
              <Button asChild size="sm" className="mt-2"><Link href={`/connections?next=${encodeURIComponent(`/actions/${id}`)}`}>Connect ERPNext</Link></Button>
            </AlertDescription>
          </Alert>
        ) : null}
        {canConfirm ? (
          <ul className="text-muted-foreground space-y-1.5">
            <li className="flex gap-2"><Check className="text-success mt-0.5 size-4 shrink-0" /><span>Created in ERPNext as a <strong className="text-foreground font-medium">Draft</strong>, under your account</span></li>
            <li className="flex gap-2"><Check className="text-success mt-0.5 size-4 shrink-0" /><span>Prices and customer tier are checked again first</span></li>
            <li className="flex gap-2"><Check className="text-success mt-0.5 size-4 shrink-0" /><span>Nothing is sent to the customer</span></li>
          </ul>
        ) : (
          <p className="text-muted-foreground">As an Admin you can reject this request. Only {requester} can confirm it.</p>
        )}
      </CardContent>
      <CardFooter className="flex flex-col gap-2">
        {canConfirm ? (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button className="w-full" disabled={busy}>{busy ? <Spinner /> : <Check />} Confirm and run</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Create this quotation in ERPNext?</AlertDialogTitle>
                <AlertDialogDescription>
                  A Draft quotation{total !== null ? ` for ${money(total)}` : ''} will be created under your ERPNext account. You can still edit or delete it in ERPNext.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <form action={action}>
                  <input type="hidden" name="id" value={id} />
                  <input type="hidden" name="decision" value="approve" />
                  <AlertDialogAction type="submit">Confirm and run</AlertDialogAction>
                </form>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : null}
        <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
          <DialogTrigger asChild>
            <Button variant="outline" className="w-full" disabled={busy}><X /> Reject</Button>
          </DialogTrigger>
          <DialogContent>
            <form action={action} className="space-y-4">
              <DialogHeader>
                <DialogTitle>Reject this request?</DialogTitle>
                <DialogDescription>Nothing will be changed. The reason is saved in the audit log.</DialogDescription>
              </DialogHeader>
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="decision" value="reject" />
              <div className="space-y-2">
                <Label htmlFor="reason">Reason</Label>
                <Textarea id="reason" name="reason" required maxLength={1000} rows={3} placeholder="For example: wrong customer, price agreed differently…" />
              </div>
              {state.error && !state.needsConnection && rejectOpen ? (
                <p className="text-destructive flex items-center gap-1.5 text-sm"><CircleAlert className="size-4" />{state.error}</p>
              ) : null}
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setRejectOpen(false)}>Cancel</Button>
                <Button type="submit" variant="destructive" disabled={busy}>{busy ? <Spinner /> : null} Reject request</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </CardFooter>
    </Card>
  );
}
