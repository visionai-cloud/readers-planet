'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { SaveStatus } from '@/components/forms/fields';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin-client';
import { useHydrated } from '@/lib/use-hydrated';
import { COURIERS } from './order-actions';

/** The rows' boxes belong to this form (`form=` on each), which opens their packing slips. */
export const BULK_FORM = 'bulk-orders';
const ticked = () => [...document.querySelectorAll<HTMLInputElement>(`input[form="${BULK_FORM}"][name="ids"]`)];

/**
 * Keeps a count of the boxes in step: on each tick, and whenever the page's rows change (`rows`, their ids), since rows
 * removed or replaced (after handing orders over, or on another page) fire no change event.
 */
function useBoxes(rows: string, sync: () => void) {
  useEffect(() => {
    sync();
    document.addEventListener('change', sync);
    return () => document.removeEventListener('change', sync);
  }, [rows, sync]);
}

/** The header's box: every order on the page, or none. */
export function SelectAll({ rows }: { rows: string }) {
  const hydrated = useHydrated();
  const [all, setAll] = useState(false);
  useBoxes(
    rows,
    useCallback(() => {
      const boxes = ticked();
      setAll(boxes.length > 0 && boxes.every((b) => b.checked));
    }, []),
  );
  return (
    <input
      type="checkbox"
      aria-label="Select every order on this page"
      disabled={!hydrated}
      checked={all}
      onChange={(e) => {
        for (const box of ticked()) box.checked = e.target.checked;
        setAll(e.target.checked);
        document.dispatchEvent(new Event('change'));
      }}
      className="size-[18px] accent-ink"
    />
  );
}

/**
 * Work on the orders ticked (design: orders.html's bulk bar): their packing slips, to print; on the list to ship, hand
 * them all to one courier. Shown once one is ticked.
 */
export function BulkBar({ handOver, rows }: { handOver: boolean; rows: string }) {
  const router = useRouter();
  const [count, setCount] = useState(0);
  const [courier, setCourier] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  useBoxes(
    rows,
    useCallback(() => setCount(ticked().filter((b) => b.checked).length), []),
  );

  const ship = async (e: FormEvent) => {
    e.preventDefault();
    if (pending) return;
    if (!courier.trim()) return setError('Enter the courier.');
    const ids = ticked()
      .filter((b) => b.checked)
      .map((b) => b.value);
    setPending(true);
    setError(null);
    const res = await adminApi<{ shipped: number[]; skipped: number[] }>('POST', 'orders/bulk-ship', {
      ids,
      courier: courier.trim(),
    });
    setPending(false);
    if (!res.ok) return setError(Object.values(res.errors)[0] ?? res.message);
    const { shipped, skipped } = res.data;
    setSaved(
      `${shipped.length} handed to ${courier.trim()}.` +
        (skipped.length ? ` ${skipped.map((n) => `RP-${n}`).join(', ')} had moved on, so were left.` : ''),
    );
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-2 empty:hidden">
      <div
        role="region"
        aria-label="Orders ticked"
        hidden={count === 0}
        className="flex flex-wrap items-center gap-3 rounded-lg bg-ink px-4 py-2.5 text-paper"
      >
        <span className="text-sm font-bold">{count === 1 ? '1 order ticked' : `${count} orders ticked`}</span>
        <Button type="submit" form={BULK_FORM} variant="outline" size="sm" className="bg-surface text-ink">
          Print packing slips
        </Button>
        {handOver && (
          <form onSubmit={ship} noValidate className="flex flex-wrap items-center gap-2">
            <label htmlFor="bulk-courier" className="text-sm">
              Courier
            </label>
            <input
              id="bulk-courier"
              value={courier}
              onChange={(e) => setCourier(e.target.value)}
              list="bulk-couriers"
              maxLength={60}
              className="h-9 w-36 rounded-md border border-input bg-surface px-2.5 text-sm text-ink"
            />
            <datalist id="bulk-couriers">
              {COURIERS.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? 'Handing over…' : 'Hand to courier'}
            </Button>
          </form>
        )}
      </div>
      <SaveStatus error={error} saved={saved} />
    </div>
  );
}
