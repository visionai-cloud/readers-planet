'use client';

import { formatPKR } from '@rp/shared';
import { MAX_QUANTITY } from '@rp/shared/cart';
import type { QuoteLine } from '@rp/shared/checkout';
import { MinusIcon, PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { useRef } from 'react';
import { BookCover } from '@/components/store/book-cover';
import { Button, buttonVariants } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { cartSavings, removeFromCart, restoreToCart, setQuantity, type CartItem } from '@/lib/cart';
import { editionLabel } from '@/lib/edition';
import { bookHref } from '@/lib/routes';
import { stockStatus, STOCK_DOT } from '@/lib/stock';
import { setWishlisted, useAccount } from '@/lib/use-account';
import { useCart } from '@/lib/use-cart';
import { cn } from '@/lib/utils';
import { useBuybar } from '@/components/store/use-buybar';
import { orderBlocked } from '@/lib/checkout-client';
import { showToast } from '../toast';
import { useDiscountCode } from '@/lib/use-discount-code';
import { DiscountCode, DiscountLine, freeDeliveryCode } from './discount-code';
import { SavedForLater } from './saved-for-later';
import { useQuote } from './use-quote';

const DOT = STOCK_DOT;

/** Focuses the element once it is on the page (the toast's Undo, a restored line): tries for about half a second. */
function focusWhenShown(selector: string, tries = 30) {
  requestAnimationFrame(() => {
    const el = document.querySelector<HTMLElement>(selector);
    if (el) el.focus();
    else if (tries > 0) focusWhenShown(selector, tries - 1);
  });
}

/** The cart: each book at today's price with its stock, quantities, and the subtotal. Delivery comes at checkout. */
export function CartView() {
  const { cart, ready, update } = useCart();
  const { code, setCode } = useDiscountCode();
  const { quote: current, latest, retry, removed } = useQuote(cart, ready, update, undefined, code);
  // While a change is re-priced, the last prices stay on screen (marked as updating), so the page doesn't jump and
  // the button just pressed keeps focus; quantities show the cart's own.
  const updating = current === undefined && latest != null;
  const quote = updating
    ? {
        ...latest,
        lines: latest.lines
          .filter((l) => cart.some((c) => c.editionId === l.editionId))
          .map((l) => ({ ...l, quantity: cart.find((c) => c.editionId === l.editionId)!.quantity })),
      }
    : current;
  // The total and Checkout bar shows on phones once the cart has books.
  useBuybar(ready && cart.length > 0 && !!quote);
  const account = useAccount();

  /**
   * Takes a book out of the cart; Undo in the toast puts it back where it was, and runs `undo` (the wishlist save).
   * Pressed from the keyboard, focus goes to Undo (the button pressed goes with the book), and from Undo back to the
   * book's Remove (Undo goes with the toast).
   */
  const takeOut = (line: QuoteLine, text: string, byKeyboard: boolean, undo?: () => void) => {
    const index = cart.findIndex((c) => c.editionId === line.editionId);
    const item: CartItem | undefined = cart[index];
    if (!item) return;
    update((c) => removeFromCart(c, line.editionId));
    showToast({
      text,
      done: true,
      action: {
        label: 'Undo',
        onClick: () => {
          const hadFocus = document.activeElement?.hasAttribute('data-toast-action') ?? false;
          update((c) => restoreToCart(c, item, index));
          undo?.();
          if (hadFocus) focusWhenShown(`[data-remove="${line.editionId}"]`);
        },
      },
    });
    if (byKeyboard) focusWhenShown('[data-toast-action]');
  };
  const remove = (line: QuoteLine, byKeyboard: boolean) => takeOut(line, `Removed ${line.title}`, byKeyboard);
  // Save for later: onto the wishlist (the account's, or this browser's), out of the cart. Once per book at a time (a
  // double tap saves once). Undo takes it off the wishlist only if it wasn't there before; while the account is still
  // loading that isn't known, so Undo leaves it there.
  const saving = useRef(new Set<string>());
  const saveForLater = async (line: QuoteLine, byKeyboard: boolean) => {
    if (saving.current.has(line.editionId)) return;
    saving.current.add(line.editionId);
    try {
      const known = account.status !== 'loading';
      const wasSaved = known && account.wishlist.has(line.slug);
      if (!wasSaved) {
        const res = await setWishlisted(line.slug, true);
        if (!res.ok) return showToast({ text: res.message, done: false });
      }
      takeOut(line, `Saved ${line.title} for later`, byKeyboard, () => {
        if (known && !wasSaved) void setWishlisted(line.slug, false);
      });
    } finally {
      saving.current.delete(line.editionId);
    }
  };

  if (!ready || (cart.length > 0 && quote === undefined)) {
    return <p className="py-10 text-ink-2">Loading your cart…</p>;
  }
  const removedNote = removed > 0 && (
    <p role="status" className="rounded-[10px] bg-soft px-3.5 py-3 text-sm">
      {removed === 1 ? 'A book in your cart is' : `${removed} books in your cart are`} no longer sold, so we took{' '}
      {removed === 1 ? 'it' : 'them'} out.
    </p>
  );
  if (cart.length === 0) {
    return (
      <>
        {removedNote}
        <Empty className="border border-line bg-surface py-12">
          <EmptyHeader>
            <EmptyTitle className="text-lg font-bold">Your cart is empty</EmptyTitle>
            <EmptyDescription>Books you add show up here.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link href="/books" className={buttonVariants()}>
              Browse books
            </Link>
          </EmptyContent>
        </Empty>
        {/* The way back from Save for later stays when the cart is empty. */}
        <SavedForLater cart={cart} update={update} />
      </>
    );
  }
  if (quote === null) {
    return (
      <div role="alert" className="flex flex-col items-start gap-3 py-6">
        <p className="font-semibold">Your cart’s prices couldn’t be loaded. Check your connection and try again.</p>
        <Button onClick={retry}>Try again</Button>
      </div>
    );
  }
  const books = quote!.lines.reduce((n, l) => n + (l.problem ? 0 : l.quantity), 0);
  const saved = cartSavings(quote!.lines.filter((l) => !l.problem));
  const blocked = updating || orderBlocked(quote);
  const groups = GROUPS.map((g) => ({ ...g, lines: quote!.lines.filter((l) => groupOf(l) === g.key) })).filter(
    (g) => g.lines.length > 0,
  );
  const free = quote!.freeOverPaisa;
  const checkout = blocked ? (
    <Button disabled className="min-w-[190px]">
      Checkout
    </Button>
  ) : (
    <Link href="/checkout" className={buttonVariants({ className: 'min-w-[190px]' })}>
      Checkout
    </Link>
  );

  return (
    <div className="grid gap-6 pb-20 lg:grid-cols-[1fr_360px] lg:items-start lg:gap-8 lg:pb-0">
      <div className="flex min-w-0 flex-col gap-4">
        {removedNote}
        {free != null && (
          <div className="flex flex-col gap-1.5">
            {quote!.subtotalPaisa >= free ? (
              <p className="text-[15px] font-semibold text-ok-ink">Your order has free delivery.</p>
            ) : (
              <p className="text-[15px]">
                Add <strong>{formatPKR(free - quote!.subtotalPaisa)}</strong> more for free delivery
              </p>
            )}
            <div aria-hidden className="h-2 overflow-hidden rounded bg-soft">
              <i
                className="block h-full rounded bg-ok"
                style={{ width: `${Math.min(100, Math.round((quote!.subtotalPaisa / free) * 100))}%` }}
              />
            </div>
          </div>
        )}
        {groups.map((g) => (
          <section key={g.key} aria-label={g.title} className="flex flex-col">
            <div className="flex items-center justify-between gap-3 py-2.5">
              <h2 className="text-[15px] font-bold">{g.title}</h2>
              <span className={cn('inline-flex h-6 items-center rounded-md px-2 text-xs font-bold', g.tag)}>
                {g.count(g.lines.reduce((n, l) => n + l.quantity, 0))}
              </span>
            </div>
            <ul
              aria-label={`Books in your cart: ${g.title.toLowerCase()}`}
              className="-mx-4 flex flex-col border-y border-line bg-surface lg:mx-0 lg:rounded-xl lg:border"
            >
              {g.lines.map((line) => (
                <CartLine
                  key={line.editionId}
                  line={line}
                  onQuantity={(q) => update((c) => setQuantity(c, line.editionId, q))}
                  onRemove={(byKeyboard) => remove(line, byKeyboard)}
                  onSaveForLater={(byKeyboard) => void saveForLater(line, byKeyboard)}
                />
              ))}
            </ul>
          </section>
        ))}
        <SavedForLater cart={cart} update={update} />
      </div>
      <aside
        className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5 lg:sticky lg:top-6"
        aria-label="Order summary"
      >
        <DiscountCode quote={current} code={code} setCode={setCode} />
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2">
          <dt>Subtotal ({books === 1 ? '1 book' : `${books} books`})</dt>
          <dd className="text-right font-semibold tabular-nums">{formatPKR(quote!.subtotalPaisa)}</dd>
          {saved > 0 && (
            <>
              <dt className="text-ink-2">You save</dt>
              <dd className="text-right font-semibold text-bad tabular-nums">{formatPKR(saved)}</dd>
            </>
          )}
          <DiscountLine quote={quote} />
          <dt className="text-ink-2">Delivery</dt>
          <dd className="text-right text-ink-3">
            {freeDeliveryCode(quote) ? `Free with ${freeDeliveryCode(quote)}` : 'Worked out at checkout'}
          </dd>
          <dt className="text-lg font-extrabold">Total</dt>
          <dd className="text-right text-lg font-extrabold tabular-nums">{formatPKR(quote!.totalPaisa)}</dd>
        </dl>
        <p role="status" className="text-sm text-ink-3 empty:hidden">
          {updating ? 'Updating prices…' : ''}
        </p>
        {!updating && blocked && (
          <p role="alert" className="text-sm font-semibold text-bad">
            {quote!.problems[0]} Change or remove the books marked above.
          </p>
        )}
        <div className="hidden lg:contents">{checkout}</div>
        <p className="text-sm text-ink-3">Pay by cash on delivery. We confirm every order by phone or WhatsApp.</p>
      </aside>
      {/* Phones: the total and Checkout stay at the foot of the screen. */}
      <div className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-3 border-t border-line bg-surface px-4 pt-2.5 pb-[calc(10px+env(safe-area-inset-bottom))] shadow-[0_-6px_16px_color-mix(in_srgb,var(--color-ink)_6%,transparent)] lg:hidden">
        <p className="min-w-0 flex-1">
          <span className="block text-[13px] text-ink-3">Total</span>
          <strong className="text-lg tabular-nums">{formatPKR(quote!.totalPaisa)}</strong>
        </p>
        {checkout}
      </div>
    </div>
  );
}

type GroupKey = 'ready' | 'order' | 'pre' | 'problem';
const groupOf = (l: QuoteLine): GroupKey =>
  l.problem
    ? 'problem'
    : l.availability.state === 'on_order'
      ? 'order'
      : l.availability.state === 'preorder'
        ? 'pre'
        : 'ready';
const plural = (n: number, one: string) => (n === 1 ? `1 ${one}` : `${n} ${one}s`);
/** The cart's books by when they can ship (design: m-cart.html). */
const GROUPS: { key: GroupKey; title: string; tag: string; count: (n: number) => string }[] = [
  { key: 'ready', title: 'In stock', tag: 'bg-ok-soft text-ok-ink', count: (n) => `${n} in stock` },
  { key: 'order', title: 'On order', tag: 'bg-marigold-soft text-marigold-ink', count: (n) => plural(n, 'book') },
  { key: 'pre', title: 'Pre-order', tag: 'bg-soft text-ink-2', count: (n) => plural(n, 'book') },
  { key: 'problem', title: 'Can’t be ordered as it is', tag: 'bg-bad-soft text-bad', count: (n) => plural(n, 'book') },
];

/** One book in the cart (exported for its tests). */
export function CartLine({
  line,
  onQuantity,
  onRemove,
  onSaveForLater,
}: {
  line: QuoteLine;
  onQuantity: (quantity: number) => void;
  /** `byKeyboard`: pressed with Enter or Space (a click event with no pointer: detail 0). */
  onRemove: (byKeyboard: boolean) => void;
  /** Moves it to the wishlist (design: m-cart.html). */
  onSaveForLater?: (byKeyboard: boolean) => void;
}) {
  const stock = stockStatus(line.availability);
  const max = Math.min(MAX_QUANTITY, line.maxQuantity ?? MAX_QUANTITY);
  return (
    <li className="grid grid-cols-[64px_1fr] gap-4 border-b border-line px-4 py-4 last:border-b-0">
      <Link href={bookHref(line.slug)} tabIndex={-1} aria-hidden>
        <BookCover slug={line.slug} title={line.title} titleUr={line.titleUr} coverPath={line.coverPath} sizes="64px" />
      </Link>
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <Link href={bookHref(line.slug)} className="font-serif text-base font-bold break-words hover:underline">
            {line.title}
          </Link>
          <span className="tabular-nums">
            <span className="font-bold">{formatPKR(line.unitPricePaisa)}</span>
            {line.wasPaisa != null && (
              <s className="ml-2 text-sm text-faint">
                <span className="sr-only">was </span>
                {formatPKR(line.wasPaisa)}
              </s>
            )}
          </span>
        </div>
        <p className="text-sm text-ink-3">
          {[line.authors.join(', '), editionLabel(line.format, line.languageCode)].filter(Boolean).join(' · ')}
        </p>
        {/* A book that can't be bought has its stock line in red: the mark the cart's message points to. */}
        <p
          className={cn(
            'flex items-center gap-2 text-sm',
            line.problemCode === 'OUT_OF_STOCK' && 'font-semibold text-bad',
          )}
        >
          <span aria-hidden className={cn('size-2 shrink-0 rounded-full', DOT[stock.tone])} />
          {stock.label}
        </p>
        {/* Other problems ("Only 2 left") on their own line; out of stock is already said above. */}
        {line.problem && line.problemCode !== 'OUT_OF_STOCK' && (
          <p className="text-sm font-semibold text-bad">{line.problem}</p>
        )}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          {line.problemCode !== 'OUT_OF_STOCK' && (
            <div className="inline-flex h-11 items-center rounded-[10px] border-[1.5px] border-input">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11 aria-disabled:opacity-40"
                aria-label={`One fewer ${line.title}`}
                aria-disabled={line.quantity <= 1}
                onClick={() => line.quantity > 1 && onQuantity(line.quantity - 1)}
              >
                <MinusIcon aria-hidden />
              </Button>
              <span aria-live="polite" className="min-w-8 text-center font-semibold tabular-nums">
                {line.quantity}
                <span className="sr-only"> {line.quantity === 1 ? 'copy' : 'copies'}</span>
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11 aria-disabled:opacity-40"
                aria-label={`One more ${line.title}`}
                aria-disabled={line.quantity >= max}
                onClick={() => line.quantity < max && onQuantity(line.quantity + 1)}
              >
                <PlusIcon aria-hidden />
              </Button>
            </div>
          )}
          {line.maxQuantity != null && line.quantity > line.maxQuantity && line.maxQuantity > 0 && (
            <Button type="button" variant="outline" size="sm" onClick={() => onQuantity(line.maxQuantity!)}>
              Change to {line.maxQuantity}
            </Button>
          )}
          <div className="ml-auto flex flex-col items-end gap-2">
            {onSaveForLater && (
              <button
                type="button"
                onClick={(e) => onSaveForLater(e.detail === 0)}
                className="inline-flex min-h-11 items-center text-sm font-semibold hover:underline lg:min-h-9"
              >
                Save for later<span className="sr-only"> {line.title}</span>
              </button>
            )}
            <button
              type="button"
              onClick={(e) => onRemove(e.detail === 0)}
              data-remove={line.editionId}
              className="inline-flex min-h-11 items-center text-sm font-semibold text-bad hover:underline lg:min-h-9"
            >
              Remove<span className="sr-only"> {line.title}</span>
            </button>
          </div>
        </div>
      </div>
    </li>
  );
}
