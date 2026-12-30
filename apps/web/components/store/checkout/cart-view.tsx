'use client';

import { formatPKR } from '@rp/shared';
import { MAX_QUANTITY } from '@rp/shared/cart';
import type { QuoteLine } from '@rp/shared/checkout';
import { MinusIcon, PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { BookCover } from '@/components/store/book-cover';
import { Button, buttonVariants } from '@/components/ui/button';
import { cartSavings, plural, removeFromCart, restoreToCart, setQuantity, type CartItem } from '@/lib/cart';
import { editionLabel } from '@/lib/edition';
import { bookHref, booksHref } from '@/lib/routes';
import { stockStatus, STOCK_DOT } from '@/lib/stock';
import { setWishlisted, useAccount } from '@/lib/use-account';
import { useCart } from '@/lib/use-cart';
import { cn } from '@/lib/utils';
import { useBuybar } from '@/components/store/use-buybar';
import { orderBlocked } from '@/lib/checkout-client';
import { showToast } from '../toast';
import { useDiscountCode } from '@/lib/use-discount-code';
import { DiscountCode, DiscountLine, freeDeliveryCode } from './discount-code';
import { COVER_SHADOW, SavedForLater } from './saved-for-later';
import { Slip, SlipRow, SlipTitle } from './slip';
import { Trolley } from './trolley';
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

/**
 * The cart: each book at today's price with its stock, quantities, and the subtotal. Delivery comes at checkout.
 * `children` (books to add) show under it once it has loaded: sooner, the cart would push them down the page.
 */
export function CartView({ children }: { children?: ReactNode }) {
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

  // The book pointed at in the list lifts on the trolley; the trolley rolls off on the way to checkout.
  const [lifted, setLifted] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const loading = !ready || (cart.length > 0 && quote === undefined);
  const empty = ready && cart.length === 0;
  const lines = empty || loading ? [] : (quote?.lines ?? []);
  const books = lines.reduce((n, l) => n + (l.problem ? 0 : l.quantity), 0);
  const saved = cartSavings(lines.filter((l) => !l.problem));
  const blocked = updating || orderBlocked(quote);
  const groups = GROUPS.map((g) => ({ ...g, lines: lines.filter((l) => groupOf(l) === g.key) })).filter(
    (g) => g.lines.length > 0,
  );
  const free = lines.length > 0 ? quote!.freeOverPaisa : null;
  const checkout = blocked ? (
    <Button disabled className="min-w-[166px] text-[17px] lg:h-14 lg:w-full">
      Checkout
    </Button>
  ) : (
    <Link
      href="/checkout"
      onClick={(e: MouseEvent) => {
        if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) setLeaving(true);
      }}
      className={buttonVariants({ className: 'min-w-[166px] text-[17px] lg:h-14 lg:w-full' })}
    >
      Checkout
    </Link>
  );

  return (
    <>
      <div
        className={cn(
          'mx-auto grid max-w-[1280px] px-4 pt-2 pb-20 lg:items-start lg:px-8 lg:pt-[18px] lg:pb-0',
          !empty && 'gap-9 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10 xl:grid-cols-[minmax(0,1fr)_384px] xl:gap-16',
        )}
      >
        {/* The trolley keeps its place in the page whatever the cart holds, so books come and go on the same one. */}
        <div className={cn('min-w-0', empty && 'mx-auto w-full max-w-[720px] text-center')}>
          <div className={cn('flex items-baseline gap-[18px]', empty ? 'justify-center' : 'max-lg:sr-only')}>
            <h1 className="font-serif text-[34px] leading-[1.05] font-[660] tracking-[-0.022em] lg:text-[54px]">
              {empty ? 'Your cart is empty' : 'Your cart'}
            </h1>
            <p aria-live="polite" className="text-lg text-ink-3">
              {lines.length > 0 &&
                plural(
                  cart.reduce((n, c) => n + c.quantity, 0),
                  'book',
                )}
            </p>
          </div>
          {removed > 0 && (
            <p role="status" className="mt-3 rounded-2xl bg-soft px-4 py-3 text-[15px]">
              {removed === 1 ? 'A book in your cart is' : `${removed} books in your cart are`} no longer sold, so we
              took {removed === 1 ? 'it' : 'them'} out.
            </p>
          )}
          <Trolley
            lines={lines}
            ready={!loading && quote !== null}
            lifted={lifted}
            leaving={leaving}
            className={cn('mt-1.5 mb-2 max-lg:-mx-3 max-lg:w-[calc(100%+24px)]', empty && 'lg:mx-auto')}
          />

          {/* As tall as a cart, so the footer doesn't come up for a moment. */}
          {loading && <p className="min-h-[70svh] py-6 text-ink-3">Loading your cart…</p>}
          {empty && (
            <>
              <p className="mb-5 text-lg text-ink-3">Books you add will wait here. You pay in cash when they arrive.</p>
              <div className="flex flex-wrap justify-center gap-3">
                <Link href="/books" className={buttonVariants()}>
                  Browse books
                </Link>
                <Link href={booksHref({ sort: 'bestselling' })} className={buttonVariants({ variant: 'outline' })}>
                  See bestsellers
                </Link>
              </div>
            </>
          )}
          {!empty && quote === null && (
            <div role="alert" className="flex flex-col items-start gap-3 py-6">
              <p className="font-semibold">
                Your cart’s prices couldn’t be loaded. Check your connection and try again.
              </p>
              <Button onClick={retry}>Try again</Button>
            </div>
          )}
          {free != null && (
            <div className="mt-3 flex flex-col gap-2 rounded-2xl bg-soft px-4 py-3.5">
              {quote!.subtotalPaisa >= free ? (
                <p className="font-semibold text-ok-ink">Your order has free delivery.</p>
              ) : (
                <p>
                  Add <strong>{formatPKR(free - quote!.subtotalPaisa)}</strong> more for free delivery
                </p>
              )}
              <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-rose">
                <i
                  className={cn(
                    'block h-full rounded-full transition-[width] duration-300',
                    quote!.subtotalPaisa >= free ? 'bg-ok' : 'bg-brand',
                  )}
                  style={{ width: `${Math.min(100, Math.round((quote!.subtotalPaisa / free) * 100))}%` }}
                />
              </div>
            </div>
          )}
          {groups.map((g) => (
            <section key={g.key} aria-label={g.title} className="mt-[22px]">
              {/* One group needs no name, unless its name is the news. */}
              <h2 className={cn('mb-2.5 font-bold', groups.length < 2 && g.key !== 'problem' && 'sr-only', g.tone)}>
                {g.title}
              </h2>
              <ul aria-label={`Books in your cart: ${g.title.toLowerCase()}`} className="border-b border-line">
                {g.lines.map((line) => (
                  <CartLine
                    key={line.editionId}
                    line={line}
                    onQuantity={(q) => update((c) => setQuantity(c, line.editionId, q))}
                    onRemove={(byKeyboard) => remove(line, byKeyboard)}
                    onSaveForLater={(byKeyboard) => void saveForLater(line, byKeyboard)}
                    onPoint={(on) => setLifted(on ? line.editionId : null)}
                  />
                ))}
              </ul>
            </section>
          ))}
          {/* The way back from Save for later stays when the cart is empty. */}
          {ready && <SavedForLater cart={cart} update={update} />}
        </div>

        {lines.length > 0 && (
          <>
            <Slip aria-label="Order summary" className="mx-1 lg:sticky lg:top-[100px] lg:mt-3">
              <SlipTitle>Order summary</SlipTitle>
              <dl className="mt-3.5 mb-2.5">
                <SlipRow label={`Subtotal (${plural(books, 'book')})`}>{formatPKR(quote!.subtotalPaisa)}</SlipRow>
                {saved > 0 && (
                  <SlipRow label="You save" look="saving">
                    {formatPKR(saved)}
                  </SlipRow>
                )}
                <DiscountLine quote={quote} />
                <SlipRow label="Delivery" look="quiet">
                  {freeDeliveryCode(quote) ? `Free with ${freeDeliveryCode(quote)}` : 'Worked out at checkout'}
                </SlipRow>
                <SlipRow label="Total" look="total">
                  {formatPKR(quote!.totalPaisa)}
                </SlipRow>
              </dl>
              <p role="status" className="mb-2.5 text-sm text-ink-3 empty:hidden">
                {updating ? 'Updating prices…' : ''}
              </p>
              <DiscountCode quote={current} code={code} setCode={setCode} />
              {!updating && blocked && (
                <p role="alert" className="mt-3.5 font-semibold text-bad">
                  {quote!.problems[0]} Change or remove the books marked in red.
                </p>
              )}
              <div className="mt-[18px] hidden lg:block">{checkout}</div>
              <p className="mt-3 text-[14.5px] leading-snug text-ink-3">
                Pay in cash when your books arrive. We confirm every order by phone or WhatsApp first.
              </p>
            </Slip>
            {/* Phones: the total and Checkout stay at the foot of the screen. */}
            <div className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-3.5 border-t border-line bg-surface px-4 pt-2.5 pb-[calc(10px+env(safe-area-inset-bottom))] shadow-[0_-10px_24px_-18px_rgb(70_20_32/0.5)] lg:hidden">
              <p className="min-w-0 flex-1">
                <span className="block text-[13.5px] leading-tight text-ink-3">Total</span>
                <strong className="text-xl font-extrabold tabular-nums">{formatPKR(quote!.totalPaisa)}</strong>
              </p>
              {checkout}
            </div>
          </>
        )}
      </div>
      {!loading && children}
    </>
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
/** The cart's books by when they can ship (design: m-cart.html). */
const GROUPS: { key: GroupKey; title: string; tone?: string }[] = [
  { key: 'ready', title: 'In stock' },
  { key: 'order', title: 'On order' },
  { key: 'pre', title: 'Pre-order' },
  { key: 'problem', title: 'Can’t be ordered as it is', tone: 'text-bad' },
];

/** One book in the cart (exported for its tests). */
export function CartLine({
  line,
  onQuantity,
  onRemove,
  onSaveForLater,
  onPoint,
}: {
  line: QuoteLine;
  onQuantity: (quantity: number) => void;
  /** `byKeyboard`: pressed with Enter or Space (a click event with no pointer: detail 0). */
  onRemove: (byKeyboard: boolean) => void;
  /** Moves it to the wishlist (design: m-cart.html). */
  onSaveForLater?: (byKeyboard: boolean) => void;
  /** The mouse came onto this line, or left it. */
  onPoint?: (on: boolean) => void;
}) {
  const stock = stockStatus(line.availability);
  const max = Math.min(MAX_QUANTITY, line.maxQuantity ?? MAX_QUANTITY);
  return (
    <li
      onPointerEnter={(e) => e.pointerType === 'mouse' && onPoint?.(true)}
      onPointerLeave={() => onPoint?.(false)}
      className="grid grid-cols-[70px_minmax(0,1fr)_auto] gap-x-[15px] gap-y-3 border-t border-line py-[18px] lg:grid-cols-[84px_minmax(0,1fr)_auto] lg:gap-x-[22px] lg:py-[22px]"
    >
      <Link
        href={bookHref(line.slug)}
        tabIndex={-1}
        aria-hidden
        className={cn(COVER_SHADOW, 'self-start lg:row-span-2')}
      >
        <BookCover slug={line.slug} title={line.title} titleUr={line.titleUr} coverPath={line.coverPath} sizes="84px" />
      </Link>
      <div className="min-w-0">
        <Link
          href={bookHref(line.slug)}
          className="-my-1.5 inline-block max-w-full py-1.5 font-serif text-[17.5px] leading-[1.22] font-[640] break-words underline-offset-4 hover:underline lg:text-xl"
        >
          {line.title}
        </Link>
        {line.titleUr && (
          <span
            lang="ur"
            dir="rtl"
            className="mx-1.5 inline-block font-urdu leading-normal whitespace-nowrap text-brand"
          >
            {line.titleUr}
          </span>
        )}
        {line.authors.length > 0 && (
          <p className="mt-0.5 text-[14.5px] text-ink-3 lg:text-[15.5px]">{line.authors.join(', ')}</p>
        )}
        <p className="mt-0.5 text-[14.5px] text-ink-3 lg:text-[15.5px]">
          {editionLabel(line.format, line.languageCode)}
        </p>
        {/* A book that can't be bought has its stock line in red: the mark the cart's message points to. */}
        <p
          className={cn(
            'mt-1.5 flex items-center gap-2 text-[14.5px] lg:text-[15.5px]',
            line.problemCode === 'OUT_OF_STOCK' ? 'font-semibold text-bad' : 'text-ink-3',
          )}
        >
          <span aria-hidden className={cn('size-2 shrink-0 rounded-full', DOT[stock.tone])} />
          {stock.label}
        </p>
        {/* Other problems ("Only 2 left") on their own line; out of stock is already said above. */}
        {line.problem && line.problemCode !== 'OUT_OF_STOCK' && (
          <p className="mt-1 font-semibold text-bad">{line.problem}</p>
        )}
      </div>
      <div className="text-right tabular-nums">
        <strong className="block text-[17px] font-bold lg:text-[19px]">
          {formatPKR(line.unitPricePaisa * line.quantity)}
        </strong>
        {line.quantity > 1 && (
          <span className="block text-[14.5px] text-ink-3">{formatPKR(line.unitPricePaisa)} each</span>
        )}
        {line.wasPaisa != null && (
          <s className="block text-[14.5px] text-faint">
            <span className="sr-only">was </span>
            {formatPKR(line.wasPaisa)}
          </s>
        )}
      </div>
      <div className="col-span-3 flex flex-wrap items-center gap-x-[18px] gap-y-1 lg:col-span-2 lg:col-start-2 lg:gap-x-[22px]">
        {line.problemCode !== 'OUT_OF_STOCK' && (
          <div
            role="group"
            aria-label={`Copies of ${line.title}`}
            className="inline-flex h-[46px] items-center rounded-full border-[1.5px] border-input"
          >
            <button
              type="button"
              className={STEP}
              aria-label={`One fewer ${line.title}`}
              aria-disabled={line.quantity <= 1}
              onClick={() => line.quantity > 1 && onQuantity(line.quantity - 1)}
            >
              <MinusIcon aria-hidden className="size-4" strokeWidth={2.6} />
            </button>
            <span aria-live="polite" className="min-w-6 text-center font-bold tabular-nums">
              {line.quantity}
              <span className="sr-only"> {line.quantity === 1 ? 'copy' : 'copies'}</span>
            </span>
            <button
              type="button"
              className={STEP}
              aria-label={`One more ${line.title}`}
              aria-disabled={line.quantity >= max}
              onClick={() => line.quantity < max && onQuantity(line.quantity + 1)}
            >
              <PlusIcon aria-hidden className="size-4" strokeWidth={2.6} />
            </button>
          </div>
        )}
        {line.maxQuantity != null && line.quantity > line.maxQuantity && line.maxQuantity > 0 && (
          <Button type="button" variant="outline" size="sm" onClick={() => onQuantity(line.maxQuantity!)}>
            Change to {line.maxQuantity}
          </Button>
        )}
        <div className="ml-auto flex items-center gap-x-[18px] lg:gap-x-[22px]">
          {onSaveForLater && (
            <button type="button" onClick={(e) => onSaveForLater(e.detail === 0)} className={LINK}>
              Save for later<span className="sr-only"> {line.title}</span>
            </button>
          )}
          <button
            type="button"
            onClick={(e) => onRemove(e.detail === 0)}
            data-remove={line.editionId}
            className={cn(LINK, 'text-bad')}
          >
            Remove<span className="sr-only"> {line.title}</span>
          </button>
        </div>
      </div>
    </li>
  );
}

const STEP =
  'inline-flex h-full w-11 items-center justify-center rounded-full hover:bg-soft aria-disabled:cursor-default aria-disabled:opacity-35 aria-disabled:hover:bg-transparent';
const LINK =
  'inline-flex min-h-11 items-center text-[15.5px] font-semibold underline decoration-line-strong underline-offset-[5px] hover:decoration-current';
