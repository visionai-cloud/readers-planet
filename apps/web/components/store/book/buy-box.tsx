'use client';

import { formatPKR } from '@rp/shared';
import type { Availability } from '@rp/shared/catalog';
import { MAX_CART_LINES, MAX_QUANTITY } from '@rp/shared/cart';
import { CheckIcon, MinusIcon, PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { AlertButton } from '@/components/store/alerts/alert-button';
import { BookCover } from '@/components/store/book-cover';
import { Button, buttonVariants } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { useBuybar } from '@/components/store/use-buybar';
import type { TogetherPick } from '@/lib/also-bought';
import { addCopies, cartCount } from '@/lib/cart';
import { fetchQuote } from '@/lib/checkout-client';
import { useCart } from '@/lib/use-cart';
import { cn } from '@/lib/utils';
import { flyToCart } from './fly-to-cart';
import { TogetherPicks } from './together-picks';

const LABEL: Partial<Record<Availability['state'], string>> = {
  in_stock: 'Add to cart',
  on_order: 'Order now',
  preorder: 'Pre-order',
};

interface BuyBoxProps {
  editionId: string;
  title: string;
  /** "Paperback, English", for the Added sheet. */
  editionLabel: string;
  pricePaisa: number;
  state: Availability['state'];
  stockLabel: string;
  stockDot: string;
  /** A WhatsApp link asking to hear when the book is back; null when WhatsApp isn't set up. */
  notifyHref: string | null;
  cover: { slug: string; title: string; titleUr: string | null; author?: string; coverPath: string | null };
  /** Books the same orders held, offered in the Added sheet (none until two customers paired them). */
  together?: TogetherPick[];
}

/**
 * The book page's buying controls (design: m-product.html, Product.dc.html): the number of copies and Add to cart
 * (Order now, Pre-order), and Buy now on desktop. On phones a bar with the price and the button stays at the foot of
 * the screen once the main button has scrolled away. Adding opens a sheet with the way to the cart and checkout, and
 * how far the cart is from free delivery.
 */
export function BuyBox(props: BuyBoxProps) {
  const { editionId, pricePaisa, state, notifyHref } = props;
  const router = useRouter();
  const { cart, update } = useCart();
  const [copies, setCopies] = useState(1);
  const [added, setAdded] = useState<{ copies: number; note: string | null } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [barShown, setBarShown] = useState(false);
  const mainButton = useRef<HTMLDivElement>(null);
  const label = LABEL[state];

  // The bar shows once the main controls are out of view (above or below), not before the page has scrolled.
  useEffect(() => {
    const el = mainButton.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setBarShown(!e!.isIntersecting && e!.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, []);
  // The floating WhatsApp button moves up above the bar while it shows.
  useBuybar(barShown);

  const add = (then?: 'checkout') => {
    let result: ReturnType<typeof addCopies> = { cart, added: 0, outcome: 'added' };
    update((c) => {
      result = addCopies(c, editionId, copies);
      return result.cart;
    });
    if (result.added === 0) {
      setProblem(
        result.outcome === 'cart-full'
          ? `Your cart has ${MAX_CART_LINES} different books, the most for one order. Remove one to add this.`
          : `You have ${MAX_QUANTITY} copies in your cart, the most for one order.`,
      );
      return;
    }
    setProblem(null);
    if (then === 'checkout') return router.push('/checkout');
    const done = {
      copies: result.added,
      note:
        result.outcome === 'most-copies' ? `Added ${result.added}: ${MAX_QUANTITY} is the most for one order.` : null,
    };
    // In the cart already; the sheet follows the cover there.
    void flyToCart().finally(() => setAdded(done));
  };

  if (!label) {
    // Out of stock: an alert in the account (signed in), or a question on WhatsApp.
    return state === 'out_of_stock' ? (
      <div className="flex flex-col gap-2 lg:items-start">
        <AlertButton
          target={{ kind: 'BACK_IN_STOCK', editionId }}
          label="Notify me when it’s back"
          setLabel="We’ll tell you when it’s back"
          big
        />
        {notifyHref && (
          <a
            href={notifyHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4 hover:decoration-2"
          >
            Or ask us on WhatsApp<span className="sr-only"> (opens WhatsApp)</span>
          </a>
        )}
      </div>
    ) : null;
  }

  const stepper = (
    <div
      role="group"
      aria-label="Copies"
      className="flex h-[52px] shrink-0 items-center rounded-full border-[1.5px] border-input bg-surface lg:h-14"
    >
      <button
        type="button"
        aria-label="One fewer copy"
        aria-disabled={copies <= 1}
        onClick={() => setCopies((n) => Math.max(1, n - 1))}
        className="inline-flex h-full w-11 items-center justify-center rounded-full lg:w-[46px] hover:bg-soft aria-disabled:text-faint"
      >
        <MinusIcon aria-hidden className="size-4" />
      </button>
      <span aria-live="polite" className="w-6 text-center font-extrabold tabular-nums">
        {copies}
        <span className="sr-only"> {copies === 1 ? 'copy' : 'copies'}</span>
      </span>
      <button
        type="button"
        aria-label="One more copy"
        aria-disabled={copies >= MAX_QUANTITY}
        onClick={() => setCopies((n) => Math.min(MAX_QUANTITY, n + 1))}
        className="inline-flex h-full w-11 items-center justify-center rounded-full lg:w-[46px] hover:bg-soft aria-disabled:text-faint"
      >
        <PlusIcon aria-hidden className="size-4" />
      </button>
    </div>
  );

  return (
    <>
      <div ref={mainButton} className="flex flex-col gap-2">
        <div className="flex gap-2.5">
          {stepper}
          <Button type="button" className="h-[52px] flex-1 text-[17px] lg:h-14 lg:text-[17.5px]" onClick={() => add()}>
            {label}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="hidden flex-[0.62] lg:inline-flex lg:h-14 lg:text-[17.5px]"
            onClick={() => add('checkout')}
          >
            Buy now
          </Button>
        </div>
        <p role="alert" className="text-sm font-semibold text-bad empty:hidden">
          {problem}
        </p>
      </div>

      {/* Phones: the price and the button, once the main ones have scrolled away. */}
      <div
        aria-hidden={!barShown}
        inert={!barShown}
        className={cn(
          'fixed inset-x-0 bottom-0 z-20 flex items-center gap-3 border-t border-line bg-surface px-4 pt-2.5 pb-[calc(10px+env(safe-area-inset-bottom))] shadow-[0_-6px_16px_color-mix(in_srgb,var(--color-ink)_6%,transparent)] transition-transform duration-350 ease-spring lg:hidden',
          !barShown && 'translate-y-[110%]',
        )}
      >
        <div className="min-w-0 flex-1">
          <p className="text-lg font-extrabold tabular-nums">{formatPKR(pricePaisa)}</p>
          <p className="flex items-center gap-1.5 text-xs text-ink-2">
            <span aria-hidden className={cn('size-[7px] rounded-full', props.stockDot)} />
            {props.stockLabel}
          </p>
        </div>
        <Button type="button" className="min-w-[170px]" onClick={() => add()}>
          {label}
        </Button>
      </div>

      <AddedSheet {...props} added={added} onClose={() => setAdded(null)} count={cartCount(cart)} />
    </>
  );
}

/** "Added to your cart": the book, how far the cart is from free delivery, and the way on. */
function AddedSheet({
  title,
  editionLabel,
  pricePaisa,
  cover,
  together = [],
  added,
  onClose,
  count,
}: BuyBoxProps & { added: { copies: number; note: string | null } | null; onClose: () => void; count: number }) {
  const { cart } = useCart();
  const [free, setFree] = useState<{ subtotal: number; over: number } | null>(null);
  // Each book added from Often bought together prices the cart again.
  const [picksAdded, setPicksAdded] = useState(0);
  useEffect(() => {
    if (!added) return;
    let live = true;
    void fetchQuote(cart).then((q) => {
      if (live) setFree(q?.freeOverPaisa != null ? { subtotal: q.subtotalPaisa, over: q.freeOverPaisa } : null);
    });
    return () => {
      live = false;
    };
    // Priced each time the sheet opens, and after each pick, with the cart as it is then.
  }, [added, picksAdded]);

  return (
    <Sheet open={added != null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="bottom"
        overlayClassName="lg:bg-ink/10"
        // Phones: from the foot of the screen. Desktop: a panel under the cart, where the book went.
        className="mx-auto w-full max-w-[560px] lg:inset-auto! lg:top-[88px]! lg:right-[max(32px,calc((100vw-1216px)/2))]! lg:mx-0 lg:w-[420px] lg:rounded-[22px]! lg:transition-[transform,opacity] lg:duration-260 lg:data-ending-style:-translate-y-2! lg:data-ending-style:opacity-0 lg:data-starting-style:-translate-y-3! lg:data-starting-style:opacity-0"
      >
        <div aria-hidden className="mx-auto mt-2 h-[5px] w-10 rounded-full bg-line-strong lg:hidden" />
        <div className="flex items-center border-b border-line px-4 pt-2 pb-3 pr-14">
          <SheetTitle className="flex items-center gap-2 font-sans text-lg font-extrabold text-ok-ink">
            <CheckIcon aria-hidden className="size-5" strokeWidth={2.6} />
            Added to your cart
          </SheetTitle>
        </div>
        <div className="flex flex-col gap-3.5 overflow-y-auto px-4 py-4">
          <div className="flex items-center gap-3">
            <span className="w-12 shrink-0">
              <BookCover {...cover} sizes="48px" />
            </span>
            <span className="min-w-0 flex-1">
              <strong className="block truncate">{title}</strong>
              <span className="text-[13px] text-ink-3">
                {editionLabel}, {added?.copies ?? 1} {(added?.copies ?? 1) === 1 ? 'copy' : 'copies'}
              </span>
            </span>
            <strong className="tabular-nums">{formatPKR(pricePaisa * (added?.copies ?? 1))}</strong>
          </div>
          {added?.note && <p className="text-sm font-semibold text-warn">{added.note}</p>}
          {free &&
            (free.subtotal >= free.over ? (
              <p className="text-[15px] font-semibold text-ok-ink">Your order has free delivery.</p>
            ) : (
              <div className="flex flex-col gap-1.5">
                <p className="text-[15px]">
                  Add <strong>{formatPKR(free.over - free.subtotal)}</strong> more for free delivery
                </p>
                <div aria-hidden className="h-2 overflow-hidden rounded bg-soft">
                  <i
                    className="block h-full rounded bg-ok"
                    style={{ width: `${Math.round((free.subtotal / free.over) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          <TogetherPicks picks={together} onAdded={() => setPicksAdded((n) => n + 1)} />
        </div>
        <div className="flex gap-2.5 border-t border-line px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
          <Link href="/cart" onClick={onClose} className={buttonVariants({ variant: 'outline', className: 'flex-1' })}>
            View cart ({count})
          </Link>
          <Link href="/checkout" onClick={onClose} className={buttonVariants({ className: 'flex-1' })}>
            Checkout
          </Link>
        </div>
      </SheetContent>
    </Sheet>
  );
}
