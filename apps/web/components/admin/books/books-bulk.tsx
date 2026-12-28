'use client';

import type { BulkWorkAction, BulkWorksResult } from '@rp/shared/catalog-admin';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { SaveStatus } from '@/components/forms/fields';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin-client';
import { cn } from '@/lib/utils';
import { bulkMessage, bulkStockQuestion, copiesLabel, parseStock } from '@/lib/admin-books';
import { useHydrated } from '@/lib/use-hydrated';

/**
 * The name of each book's box in the list (the server draws them; these read and set them). Each box carries its
 * book's edition count (`data-editions`), for what Set stock asks.
 */
export const BOOK_BOX = 'bulk-book';
const boxes = () => [...document.querySelectorAll<HTMLInputElement>(`input[name="${BOOK_BOX}"]`)];

/**
 * Keeps a count of the boxes in step: on each tick, and whenever the page's books change (`rows`, their ids), since rows
 * replaced (another page, a search) fire no change event.
 */
function useBoxes(rows: string, sync: () => void) {
  useEffect(() => {
    sync();
    document.addEventListener('change', sync);
    return () => document.removeEventListener('change', sync);
  }, [rows, sync]);
}

const setAll = (checked: boolean) => {
  for (const box of boxes()) box.checked = checked;
  document.dispatchEvent(new Event('change'));
};

/** The header's box: every book on the page, or none. */
export function SelectAllBooks({ rows }: { rows: string }) {
  const hydrated = useHydrated();
  const [all, setAllState] = useState(false);
  useBoxes(
    rows,
    useCallback(() => {
      const b = boxes();
      setAllState(b.length > 0 && b.every((x) => x.checked));
    }, []),
  );
  return (
    <input
      type="checkbox"
      aria-label="Select every book on this page"
      disabled={!hydrated}
      checked={all}
      onChange={(e) => setAll(e.target.checked)}
      className="size-[18px] accent-ink"
    />
  );
}

/**
 * Work on the books ticked (design: books.html's bulk bar): hide them from the store or show them, set every edition's
 * stock, put every edition on sale at a percentage off or end their sale, or move them to a category (it becomes their
 * main one) or add them to one. Shown once one is ticked; says what it did.
 */
export function BooksBulkBar({ rows, categories }: { rows: string; categories: { value: string; label: string }[] }) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [count, setCount] = useState(0);
  const [category, setCategory] = useState('');
  const [percent, setPercent] = useState('');
  const [copies, setCopies] = useState('');
  const [pending, setPending] = useState<BulkWorkAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  useBoxes(
    rows,
    useCallback(() => setCount(boxes().filter((b) => b.checked).length), []),
  );
  const categoryName = categories.find((c) => c.value === category)?.label ?? '';

  const run = async (action: BulkWorkAction) => {
    if (pending) return;
    if ((action === 'move' || action === 'add') && !category) return setError('Choose a category first.');
    const off = Number(percent.trim().replace(/%$/, ''));
    if (action === 'sale' && !(Number.isInteger(off) && off >= 1 && off <= 90)) {
      return setError('Enter how much off: 1% to 90%.');
    }
    // The same rule as each edition's own stock box: digits only, 0 to 1,000,000.
    const stockQty = parseStock(copies);
    if (action === 'stock' && stockQty == null) {
      return setError('Enter the copies in stock: a whole number from 0 to 1,000,000.');
    }
    const ticked = boxes().filter((b) => b.checked);
    const ids = ticked.map((b) => b.value);
    const what = ids.length === 1 ? '1 book' : `${ids.length} books`;
    const question = {
      move: `Move ${what} to ${categoryName}? It becomes their main category, replacing the old one.`,
      // Both replace any sale price set by hand on an edition.
      sale: `Put ${what} on sale at ${off}% off? Each edition's sale price becomes its price less ${off}%, rounded down to the rupee, replacing any it has.`,
      'end-sale': `End the sale on ${what}? Every edition goes back to its full price.`,
      stock: bulkStockQuestion({
        books: ids.length,
        several: ticked.filter((b) => Number(b.dataset.editions) > 1).length,
        copies: stockQty ?? 0,
      }),
    }[action as 'move' | 'sale' | 'end-sale' | 'stock'];
    if (question && !window.confirm(question)) return;
    setPending(action);
    setError(null);
    setSaved(null);
    const res = await adminApi<BulkWorksResult>('POST', 'catalog/works/bulk', {
      ids,
      action,
      ...(action === 'move' || action === 'add' ? { categoryId: category } : {}),
      ...(action === 'sale' ? { percent: off } : {}),
      ...(action === 'stock' ? { stockQty: stockQty! } : {}),
    });
    setPending(null);
    if (!res.ok) return setError(Object.values(res.errors)[0] ?? res.message);
    const detail = action === 'sale' ? `${off}%` : action === 'stock' ? copiesLabel(stockQty!) : categoryName;
    setSaved(bulkMessage(action, res.data, detail));
    setAll(false);
    router.refresh();
  };

  const busy = !hydrated || pending !== null;
  // The messages stay in the page (so they're read out when they change); only the space around them comes and goes.
  const showing = count > 0 || error !== null || saved !== null;
  return (
    <div className={cn('flex flex-col gap-2 px-3.5', showing && 'pt-3.5')}>
      <div
        role="region"
        aria-label="Books ticked"
        hidden={count === 0}
        className="flex flex-wrap items-center gap-2.5 rounded-lg bg-ink px-4 py-2.5 text-paper"
      >
        <span className="text-sm font-bold">{count === 1 ? '1 book ticked' : `${count} books ticked`}</span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="bg-surface text-ink"
          disabled={busy}
          onClick={() => void run('hide')}
        >
          {pending === 'hide' ? 'Hiding…' : 'Hide from store'}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="bg-surface text-ink"
          disabled={busy}
          onClick={() => void run('show')}
        >
          {pending === 'show' ? 'Showing…' : 'Show on store'}
        </Button>
        <span className="flex flex-wrap items-center gap-2">
          <label htmlFor="bulk-copies" className="text-sm">
            Copies
          </label>
          <input
            id="bulk-copies"
            inputMode="numeric"
            autoComplete="off"
            value={copies}
            onChange={(e) => {
              setCopies(e.target.value);
              setError(null);
            }}
            className="h-11 w-20 rounded-md border border-input bg-surface px-2 text-base text-ink tabular-nums lg:h-9 lg:w-16 lg:text-sm"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="bg-surface text-ink"
            disabled={busy}
            onClick={() => void run('stock')}
          >
            {pending === 'stock' ? 'Setting stock…' : 'Set stock'}
          </Button>
        </span>
        <span className="flex flex-wrap items-center gap-2">
          <label htmlFor="bulk-percent" className="text-sm">
            % off
          </label>
          <input
            id="bulk-percent"
            inputMode="numeric"
            autoComplete="off"
            value={percent}
            onChange={(e) => {
              setPercent(e.target.value);
              setError(null);
            }}
            className="h-11 w-20 rounded-md border border-input bg-surface px-2 text-base text-ink tabular-nums lg:h-9 lg:w-16 lg:text-sm"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="bg-surface text-ink"
            disabled={busy}
            onClick={() => void run('sale')}
          >
            {pending === 'sale' ? 'Putting on sale…' : 'Put on sale'}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="bg-surface text-ink"
            disabled={busy}
            onClick={() => void run('end-sale')}
          >
            {pending === 'end-sale' ? 'Ending sale…' : 'End sale'}
          </Button>
        </span>
        <span className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <label htmlFor="bulk-category" className="text-sm">
            Category
          </label>
          <select
            id="bulk-category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setError(null);
            }}
            className="h-11 max-w-[16rem] rounded-md border border-input bg-surface px-2 text-base text-ink lg:h-9 lg:text-sm"
          >
            <option value="">Choose…</option>
            {categories.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="bg-surface text-ink"
            disabled={busy}
            onClick={() => void run('move')}
          >
            {pending === 'move' ? 'Moving…' : 'Move to category'}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="bg-surface text-ink"
            disabled={busy}
            onClick={() => void run('add')}
          >
            {pending === 'add' ? 'Adding…' : 'Add to category'}
          </Button>
        </span>
      </div>
      <SaveStatus error={error} saved={saved} />
    </div>
  );
}
