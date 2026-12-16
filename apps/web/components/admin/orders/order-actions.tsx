'use client';

import type { AdminOrder } from '@rp/shared/admin-orders';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';
import { FormSection, SaveStatus, TextArea, TextField } from '@/components/forms/fields';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin-client';

// Couriers staff use most, offered as they type; any other name is fine.
const COURIERS = ['TCS', 'Leopards', 'PostEx', 'M&P', 'Trax', 'Pakistan Post'];

/** One step on an order: its form, its button, and what happened. The page reloads the order afterwards. */
function Step({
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
        <Button type="submit" variant={variant} disabled={pending}>
          {pending ? pendingLabel : button}
        </Button>
        <SaveStatus error={error} saved={null} />
      </div>
    </form>
  );
}

/** What staff can do with the order now, from the API's own list of allowed steps. */
export function OrderActions({ order }: { order: AdminOrder }) {
  const [changed, setChanged] = useState<string | null>(null);
  const can = (a: AdminOrder['actions'][number]) => order.actions.includes(a);
  if (order.actions.length === 0 && !changed) return null;
  const step = { id: order.id, onChanged: setChanged };
  return (
    <FormSection title="Next step">
      {changed && (
        <p role="alert" className="rounded-[10px] bg-marigold-soft px-3.5 py-3 text-sm font-semibold">
          {changed} It’s shown as it is now.
        </p>
      )}
      {order.actions.length === 0 && <p className="text-ink-2">Nothing left to do on this order.</p>}
      {can('confirm') && (
        <Step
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
        </Step>
      )}
      {can('ship') && (
        <Step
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
        </Step>
      )}
      {can('deliver') && (
        <Step
          {...step}
          path="deliver"
          body={() => ({})}
          button={order.paymentMethod === 'COD' ? 'Mark delivered, cash collected' : 'Mark delivered'}
          pendingLabel="Saving…"
        />
      )}
      {can('cancel') && (
        <details className="rounded-[10px] border border-line p-4">
          <summary className="cursor-pointer font-semibold">Cancel this order</summary>
          <div className="pt-4">
            <Step
              {...step}
              path="cancel"
              body={(f) => ({ reason: f.get('reason') })}
              button="Cancel order"
              pendingLabel="Cancelling…"
              variant="outline"
              confirmQuestion="Cancel this order? Copies it took from the shelf go back into stock."
            >
              <TextArea id="reason" label="Why is it cancelled?" rows={2} maxLength={300} required />
            </Step>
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
      <Step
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
      </Step>
    </div>
  );
}
