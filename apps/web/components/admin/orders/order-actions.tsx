'use client';

import { formatPKR } from '@rp/shared';
import {
  CALL_OUTCOME_LABELS,
  CALL_OUTCOMES,
  type AdminOrder,
  type CallOutcome as CallOutcomeValue,
} from '@rp/shared/admin-orders';
import { orderLabel, PREPAY_AFTER_REFUSALS } from '@rp/shared/checkout';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';
import { FormSection, SaveStatus, TextArea, TextField } from '@/components/forms/fields';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin-client';
import { useHydrated } from '@/lib/use-hydrated';

// Couriers staff use most, offered as they type; any other name is fine.
export const COURIERS = ['TCS', 'Leopards', 'PostEx', 'M&P', 'Trax', 'Pakistan Post'];

/**
 * One step on an order: its form, its button, and what happened. The page reloads the order afterwards. The button
 * waits for the page's script (exported for its tests).
 */
export function OrderStep({
  id,
  path,
  body,
  button,
  pendingLabel,
  variant = 'default',
  confirmQuestion,
  onDone,
  onChanged,
  children,
}: {
  id: string;
  path: string;
  body: (form: FormData) => object;
  button: string;
  pendingLabel: string;
  variant?: 'default' | 'outline' | 'dark';
  confirmQuestion?: string;
  onDone?: () => void;
  /** The order moved since the page loaded: said by the panel, which outlives this step. */
  onChanged?: (message: string) => void;
  children?: ReactNode;
}) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending || (confirmQuestion && !window.confirm(confirmQuestion))) return;
    setPending(true);
    setError(null);
    const res = await adminApi<AdminOrder>('POST', `orders/${id}/${path}`, body(new FormData(e.currentTarget)));
    setPending(false);
    if (!res.ok) {
      // Someone else moved the order: show it as it is now, and say why it changed (this step may be gone).
      if (res.code === 'ORDER_CHANGED') {
        onChanged?.(res.message);
        router.refresh();
        return;
      }
      setError(Object.values(res.errors)[0] ?? res.message);
      return;
    }
    onDone?.();
    router.refresh();
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant={variant} disabled={pending || !hydrated}>
          {pending ? pendingLabel : button}
        </Button>
        <SaveStatus error={error} saved={null} />
      </div>
    </form>
  );
}

/**
 * A confirmation call that didn't settle the order (design: cod-queue.html's outcome buttons): no answer, call back
 * later, wrong number, with an optional note. Saved on the timeline; the queue counts the calls.
 */
function CallOutcome({ id, onChanged }: { id: string; onChanged: (message: string) => void }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [pending, setPending] = useState<CallOutcomeValue | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const send = async (outcome: CallOutcomeValue) => {
    if (pending) return;
    setPending(outcome);
    setError(null);
    setSaved(null);
    const res = await adminApi<AdminOrder>('POST', `orders/${id}/call`, { outcome, note: note.trim() || null });
    setPending(null);
    if (!res.ok) {
      if (res.code === 'ORDER_CHANGED') {
        onChanged(res.message);
        router.refresh();
        return;
      }
      setError(Object.values(res.errors)[0] ?? res.message);
      return;
    }
    setNote('');
    setSaved(`Saved: ${CALL_OUTCOME_LABELS[outcome]}.`);
    router.refresh();
  };
  return (
    <fieldset className="flex flex-col gap-3 rounded-[10px] border border-line p-4">
      <legend className="px-1 text-sm font-bold">The call didn’t settle it?</legend>
      <TextField
        id="call-note"
        label="What they said (optional)"
        hint="Like “call after 5 pm”."
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={300}
      />
      <div className="flex flex-wrap gap-2">
        {CALL_OUTCOMES.map((outcome) => (
          <Button
            key={outcome}
            type="button"
            variant="outline"
            size="sm"
            disabled={!hydrated || pending != null}
            onClick={() => void send(outcome)}
          >
            {pending === outcome ? 'Saving…' : CALL_OUTCOME_LABELS[outcome]}
          </Button>
        ))}
      </div>
      <SaveStatus error={error} saved={saved} />
    </fieldset>
  );
}

/** What staff can do with the order now, from the API's own list of allowed steps. */
export function OrderActions({ order }: { order: AdminOrder }) {
  const [changed, setChanged] = useState<string | null>(null);
  const can = (a: AdminOrder['actions'][number]) => order.actions.includes(a);
  if (order.actions.length === 0 && !changed) return null;
  const step = { id: order.id, onChanged: setChanged };
  // The receipt on the page (the newest waiting): verify and reject act on this one only.
  const waitingReceipt = order.payments.findLast((p) => p.status === 'PENDING')?.id;
  return (
    <FormSection title="Next step">
      {changed && (
        <p role="alert" className="rounded-[10px] bg-marigold-soft px-3.5 py-3 text-sm font-semibold">
          {changed} It’s shown as it is now.
        </p>
      )}
      {order.actions.length === 0 && <p className="text-ink-2">Nothing left to do on this order.</p>}
      {can('confirm') && order.paymentMethod === 'COD' && <CallOutcome id={order.id} onChanged={setChanged} />}
      {can('confirm') && (
        <OrderStep
          {...step}
          path="confirm"
          body={(f) => ({ note: f.get('confirm-note') })}
          button="Confirm order"
          pendingLabel="Confirming…"
        >
          <p className="text-sm text-ink-2">
            Call or WhatsApp the customer first. Confirm once they’ve said yes to the order and the address.
          </p>
          <TextField id="confirm-note" label="Note (optional)" hint="Like “Confirmed on WhatsApp”." maxLength={500} />
        </OrderStep>
      )}
      {can('verify-payment') && (
        <OrderStep
          {...step}
          path="verify-payment"
          body={() => ({ paymentId: waitingReceipt })}
          button="Payment received: confirm order"
          pendingLabel="Saving…"
          confirmQuestion={`Has ${formatPKR(order.totalPaisa)} arrived in the shop’s account? The order will be confirmed.`}
        >
          <p className="text-sm text-ink-2">
            Open the receipt below and check the amount and the reference ({orderLabel(order.number)}) in the shop’s
            account before marking it received.
          </p>
        </OrderStep>
      )}
      {can('reject-payment') && (
        <details className="rounded-[10px] border border-line p-4">
          <summary className="cursor-pointer font-semibold">The receipt doesn’t match</summary>
          <div className="pt-4">
            <OrderStep
              {...step}
              path="reject-payment"
              body={(f) => ({ paymentId: waitingReceipt, reason: f.get('reject-reason') })}
              button="Reject receipt"
              pendingLabel="Saving…"
              variant="outline"
            >
              <TextArea
                id="reject-reason"
                label="What should the customer fix?"
                hint="They see this on their order page, and can send another receipt."
                rows={2}
                maxLength={300}
                required
              />
            </OrderStep>
          </div>
        </details>
      )}
      {can('mark-refunded') && (
        <OrderStep
          {...step}
          path="mark-refunded"
          body={() => ({})}
          button="Refund sent: mark refunded"
          pendingLabel="Saving…"
          confirmQuestion={`Have you sent ${formatPKR(order.totalPaisa)} back to the customer?`}
        >
          <p className="text-sm text-ink-2">
            {order.fulfilmentStatus === 'RETURNED_TO_ORIGIN'
              ? `This order was paid, and the parcel came back. If you refund it, send ${formatPKR(order.totalPaisa)} back to the customer, then mark it refunded.`
              : `This order was paid, then cancelled: send ${formatPKR(order.totalPaisa)} back to the customer, then mark it refunded.`}
          </p>
        </OrderStep>
      )}
      {can('ship') && (
        <OrderStep
          {...step}
          path="ship"
          body={(f) => ({ courier: f.get('courier'), trackingNo: f.get('trackingNo') })}
          button="Mark shipped"
          pendingLabel="Saving…"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField id="courier" label="Courier" list="couriers" required maxLength={60} />
            <datalist id="couriers">
              {COURIERS.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
            <TextField id="trackingNo" label="Tracking number (optional)" maxLength={60} spellCheck={false} />
          </div>
        </OrderStep>
      )}
      {can('deliver') && (
        <OrderStep
          {...step}
          path="deliver"
          body={() => ({})}
          button={order.paymentMethod === 'COD' ? 'Mark delivered, cash collected' : 'Mark delivered'}
          pendingLabel="Saving…"
        />
      )}
      {can('return') && (
        <details className="rounded-[10px] border border-line p-4">
          <summary className="cursor-pointer font-semibold">The parcel came back</summary>
          <div className="pt-4">
            <OrderStep
              {...step}
              path="return"
              body={(f) => ({ reason: f.get('return-reason') })}
              button="Mark returned"
              pendingLabel="Saving…"
              variant="outline"
              confirmQuestion="Mark this parcel returned? The order closes and its copies go back into stock."
            >
              <p className="text-sm text-ink-2">
                Once the courier brings it back. After {PREPAY_AFTER_REFUSALS} returned parcels, checkout stops offering
                this number cash on delivery: it pays first.
              </p>
              <TextArea
                id="return-reason"
                label="What happened?"
                hint="Like “refused at the door” or “not home after three tries”."
                rows={2}
                maxLength={300}
                required
              />
            </OrderStep>
          </div>
        </details>
      )}
      {can('cancel') && (
        <details className="rounded-[10px] border border-line p-4">
          <summary className="cursor-pointer font-semibold">Cancel this order</summary>
          <div className="pt-4">
            <OrderStep
              {...step}
              path="cancel"
              body={(f) => ({ reason: f.get('reason') })}
              button="Cancel order"
              pendingLabel="Cancelling…"
              variant="outline"
              confirmQuestion="Cancel this order? Copies it took from the shelf go back into stock."
            >
              <TextArea id="reason" label="Why is it cancelled?" rows={2} maxLength={300} required />
            </OrderStep>
          </div>
        </details>
      )}
    </FormSection>
  );
}

/** A note on the order's timeline, for the next person who works on it. */
export function NoteForm({ orderId }: { orderId: string }) {
  const [key, setKey] = useState(0);
  return (
    <div key={key}>
      <OrderStep
        id={orderId}
        path="notes"
        body={(f) => ({ message: f.get('note-message') })}
        // A fresh, empty box for the next note.
        onDone={() => setKey((k) => k + 1)}
        button="Add note"
        pendingLabel="Adding…"
        variant="outline"
      >
        <TextArea id="note-message" label="Add a note" rows={2} maxLength={1000} />
      </OrderStep>
    </div>
  );
}
