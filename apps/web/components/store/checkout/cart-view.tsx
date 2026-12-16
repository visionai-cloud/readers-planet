'use client';

import { formatPKR } from '@rp/shared';
import { MAX_QUANTITY } from '@rp/shared/cart';
import type { QuoteLine } from '@rp/shared/checkout';
import { MinusIcon, PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { BookCover } from '@/components/store/book-cover';
import { Button, buttonVariants } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { removeFromCart, setQuantity } from '@/lib/cart';
import { editionLabel } from '@/lib/edition';
import { bookHref } from '@/lib/routes';
import { stockStatus } from '@/lib/stock';
import { useCart } from '@/lib/use-cart';
import { cn } from '@/lib/utils';
import { useQuote } from './use-quote';

const DOT = { ok: 'bg-ok', warn: 'bg-warn', pre: 'bg-pre', out: 'bg-faint' } as const;

/** The cart: each book at today's price with its stock, quantities, and the subtotal. Delivery comes at checkout. */
export function CartView() {
  const { cart, ready, update } = useCart();
  const { quote, retry, removed } = useQuote(cart, ready, update);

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
  const blocked = quote!.problems.length > 0;

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_360px] lg:items-start">
      {removedNote && <div className="lg:col-span-2">{removedNote}</div>}
      <ul
        className="flex flex-col border-y border-line bg-surface lg:rounded-xl lg:border"
        aria-label="Books in your cart"
      >
        {quote!.lines.map((line) => (
          <CartLine
            key={line.editionId}
            line={line}
            onQuantity={(q) => update((c) => setQuantity(c, line.editionId, q))}
            onRemove={() => update((c) => removeFromCart(c, line.editionId))}
          />
        ))}
      </ul>
      <aside className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5" aria-label="Order summary">
        <p className="flex justify-between gap-4">
          <span>Subtotal ({books === 1 ? '1 book' : `${books} books`})</span>
          <span className="font-semibold tabular-nums">{formatPKR(quote!.subtotalPaisa)}</span>
        </p>
        <p className="flex justify-between gap-4 text-ink-2">
          <span>Delivery</span>
          <span>Worked out at checkout</span>
        </p>
        {blocked && (
          <p role="alert" className="text-sm font-semibold text-bad">
            {quote!.problems[0]} Change or remove the books marked above.
          </p>
        )}
        {blocked ? (
          <Button disabled>Checkout</Button>
        ) : (
          <Link href="/checkout" className={buttonVariants()}>
            Checkout
          </Link>
        )}
        <p className="text-sm text-ink-3">Pay by cash on delivery. We confirm every order by phone or WhatsApp.</p>
      </aside>
    </div>
  );
}

function CartLine({
  line,
  onQuantity,
  onRemove,
}: {
  line: QuoteLine;
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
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
        <p className="flex items-center gap-2 text-sm">
          <span aria-hidden className={cn('size-2 shrink-0 rounded-full', DOT[stock.tone])} />
          {stock.label}
        </p>
        {line.problem && <p className="text-sm font-semibold text-bad">{line.problem}</p>}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          {line.problemCode !== 'OUT_OF_STOCK' && (
            <div className="inline-flex h-11 items-center rounded-[10px] border-[1.5px] border-input">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11"
                aria-label={`One fewer ${line.title}`}
                disabled={line.quantity <= 1}
                onClick={() => onQuantity(line.quantity - 1)}
              >
                <MinusIcon aria-hidden />
              </Button>
              <span className="min-w-8 text-center font-semibold tabular-nums" aria-label={`Quantity ${line.quantity}`}>
                {line.quantity}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11"
                aria-label={`One more ${line.title}`}
                disabled={line.quantity >= max}
                onClick={() => onQuantity(line.quantity + 1)}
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
          <Button type="button" variant="link" size="sm" onClick={onRemove}>
            Remove<span className="sr-only"> {line.title}</span>
          </Button>
        </div>
      </div>
    </li>
  );
}
