'use client';

import { CheckIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useId, useState, type KeyboardEvent } from 'react';
import { parseStock } from '@/lib/admin-books';
import { adminApi } from '@/lib/admin-client';
import { cn } from '@/lib/utils';

/**
 * An edition's stock, set from the books list: saved on Enter or when the field is left, Escape puts it back; it can't
 * be changed while a save is on its way. The API only takes it while the count is still the one shown, so a copy an
 * order took meanwhile isn't counted back in.
 */
export function StockInput({ editionId, stockQty, label }: { editionId: string; stockQty: number; label: string }) {
  const router = useRouter();
  const errorId = useId();
  const [value, setValue] = useState(String(stockQty));
  const [was, setWas] = useState(stockQty);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);
  // A new count from the server (after any save on the page) replaces what is shown, unless this field already has it:
  // the count it saved, or heard from a refused save. The refresh after a save brings that count back, and mustn't
  // reset a number typed since.
  const [shown, setShown] = useState(stockQty);
  const [known, setKnown] = useState<number | null>(null);
  if (stockQty !== shown) {
    setShown(stockQty);
    if (stockQty !== known) {
      setWas(stockQty);
      setValue(String(stockQty));
    }
  }

  const save = async () => {
    // The field can't change while a save is on its way (readOnly), so there is nothing newer to lose.
    if (pending) return;
    const n = parseStock(value);
    if (n === null) {
      setError('Enter a whole number of copies.');
      return;
    }
    if (n === was) {
      setError(null);
      return;
    }
    setPending(true);
    setSaved(false);
    const res = await adminApi<{ stockQty: number }>('PUT', `catalog/editions/${editionId}/stock`, {
      stockQty: n,
      was,
    });
    setPending(false);
    if (res.ok) {
      setKnown(res.data.stockQty);
      setWas(res.data.stockQty);
      setValue(String(res.data.stockQty));
      setError(null);
      setSaved(true);
      router.refresh();
      return;
    }
    const now = res.details?.stockQty;
    if (res.code === 'STOCK_CHANGED' && typeof now === 'number') {
      setKnown(now);
      setWas(now);
      setValue(String(now));
    }
    setError(res.message);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void save();
    } else if (e.key === 'Escape' && !pending) {
      setValue(String(was));
      setError(null);
    }
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-1.5">
        <span aria-hidden className={cn('size-4 text-ok', saved && !pending ? 'visible' : 'invisible')}>
          <CheckIcon className="size-4" />
        </span>
        <input
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setSaved(false);
          }}
          onBlur={() => void save()}
          onKeyDown={onKeyDown}
          inputMode="numeric"
          autoComplete="off"
          aria-label={`Stock, ${label}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          aria-busy={pending || undefined}
          readOnly={pending}
          maxLength={7}
          className="h-11 w-[76px] lg:h-9 rounded-md border-[1.5px] border-input bg-surface px-2.5 text-right text-sm tabular-nums aria-invalid:border-bad"
        />
      </div>
      <span role="status" className="sr-only">
        {saved && !pending ? `Stock saved: ${value}` : ''}
      </span>
      {error && (
        <span id={errorId} role="alert" className="max-w-48 text-right text-xs font-semibold text-bad">
          {error}
        </span>
      )}
    </div>
  );
}
