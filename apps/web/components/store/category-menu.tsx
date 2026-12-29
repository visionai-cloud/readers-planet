'use client';

import type { CategoryNode } from '@rp/shared/catalog';
import { ChevronLeftIcon, ChevronRightIcon, MenuIcon } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { allOf } from '@/lib/categories';
import { AUTHORS_HREF, booksHref, categoryHref, PRINT_HREF, REQUEST_BOOK_HREF, SAVED_HREF } from '@/lib/routes';
import { cn } from '@/lib/utils';
import { AccountRow } from './account-links';

const count = new Intl.NumberFormat('en');
const ROW =
  'flex min-h-14 w-full items-center gap-3 border-b border-line px-4 py-2 text-left text-base last:border-b-0 hover:bg-soft';
const PANEL = 'absolute inset-0 overflow-y-auto overscroll-contain transition-transform duration-400 ease-spring';

function Name({ category, bold }: { category: CategoryNode; bold?: boolean }) {
  return (
    <span className="min-w-0 flex-1">
      <span className={cn(bold && 'font-bold')}>{category.name}</span>
      {category.nameUr && (
        <>
          {' '}
          <span lang="ur" dir="rtl" className="font-urdu text-sm text-ink-3">
            {category.nameUr}
          </span>
        </>
      )}
    </span>
  );
}

function Count({ n }: { n: number }) {
  return (
    <span className="text-[13px] text-ink-3">
      {count.format(n)}
      <span className="sr-only"> books</span>
    </span>
  );
}

const Chevron = () => <ChevronRightIcon aria-hidden className="size-[18px] shrink-0 text-ink-3" />;

/**
 * The two-tap category menu (CLAUDE.md, from Readings): tap a category, then pick one of its subcategories or all of
 * it. Phones only: desktop has the mega menu (mega-menu.tsx).
 * First the account; below the categories: the store's services (Print on demand once it is open), Request a book, Track your order and
 * the Wishlist.
 */
export function CategoryMenu({ categories, print }: { categories: CategoryNode[]; print: boolean }) {
  const [open, setOpen] = useState(false);
  // The open category stays rendered while its panel slides away, so `atSub` says which panel shows.
  const [current, setCurrent] = useState<CategoryNode | null>(null);
  const [atSub, setAtSub] = useState(false);
  const backRef = useRef<HTMLButtonElement>(null);
  const rowRefs = useRef(new Map<string, HTMLButtonElement>());

  const showSub = (c: CategoryNode) => {
    setCurrent(c);
    setAtSub(true);
    requestAnimationFrame(() => backRef.current?.focus({ preventScroll: true }));
  };
  const showTop = () => {
    setAtSub(false);
    requestAnimationFrame(() => current && rowRefs.current.get(current.path)?.focus({ preventScroll: true }));
  };
  // Closing from a link doesn't go through onOpenChange (it only reports the sheet's own close actions), so reset here.
  const close = () => {
    setOpen(false);
    setAtSub(false);
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setAtSub(false);
      }}
    >
      <SheetTrigger className="inline-flex size-11 items-center justify-center rounded-full border border-line-strong/60 bg-surface hover:bg-soft active:scale-[.97]">
        <MenuIcon aria-hidden className="size-5" />
        <span className="sr-only">Menu</span>
      </SheetTrigger>
      <SheetContent side="left">
        <div className="flex min-h-14 shrink-0 items-center border-b border-line pr-14 pl-4">
          <SheetTitle>Browse</SheetTitle>
        </div>
        <div className="relative flex-1 overflow-hidden">
          <div inert={atSub} className={cn(PANEL, atSub && '-translate-x-[30%]')}>
            <div className="p-4">
              <Link href={booksHref()} onClick={close} className={buttonVariants({ className: 'w-full' })}>
                New releases and bestsellers
              </Link>
            </div>
            <div className="mb-3 border-y border-line bg-surface">
              <AccountRow className={ROW} onClick={close} />
            </div>
            <ul className="border-y border-line bg-surface">
              {categories.map((c) => (
                <li key={c.path}>
                  {c.children.length > 0 ? (
                    <button
                      type="button"
                      ref={(el) => {
                        if (el) rowRefs.current.set(c.path, el);
                        else rowRefs.current.delete(c.path);
                      }}
                      onClick={() => showSub(c)}
                      className={ROW}
                    >
                      <Name category={c} bold />
                      <Count n={c.workCount} />
                      <Chevron />
                    </button>
                  ) : (
                    <Link href={categoryHref(c.path)} onClick={close} className={ROW}>
                      <Name category={c} bold />
                      <Count n={c.workCount} />
                      <Chevron />
                    </Link>
                  )}
                </li>
              ))}
            </ul>
            <ul className="mt-3 border-y border-line bg-surface">
              <li>
                <Link href={AUTHORS_HREF} onClick={close} className={ROW}>
                  <span className="min-w-0 flex-1">Authors A–Z</span>
                  <Chevron />
                </Link>
              </li>
              {print && (
                <li>
                  <Link href={PRINT_HREF} onClick={close} className={ROW}>
                    <span className="min-w-0 flex-1">Print on demand</span>
                    <span className="inline-flex h-6 items-center rounded-md bg-brand-soft px-2 text-xs font-bold text-brand-ink">
                      New
                    </span>
                    <Chevron />
                  </Link>
                </li>
              )}
              <li>
                <Link href={REQUEST_BOOK_HREF} onClick={close} className={ROW}>
                  <span className="min-w-0 flex-1">Request a book</span>
                  <Chevron />
                </Link>
              </li>
              <li>
                <Link href="/track" onClick={close} className={ROW}>
                  <span className="min-w-0 flex-1">Track your order</span>
                  <Chevron />
                </Link>
              </li>
              <li>
                <Link href={SAVED_HREF} onClick={close} className={ROW}>
                  <span className="min-w-0 flex-1">Wishlist</span>
                  <Chevron />
                </Link>
              </li>
            </ul>
          </div>

          <div inert={!atSub} className={cn(PANEL, 'bg-surface', atSub ? 'translate-x-0' : 'translate-x-[102%]')}>
            {current && (
              <>
                <button
                  ref={backRef}
                  type="button"
                  onClick={showTop}
                  className={buttonVariants({ variant: 'ghost', className: 'm-1.5 px-3' })}
                >
                  <ChevronLeftIcon aria-hidden className="size-5" />
                  All categories
                </button>
                <h2 className="px-4 pb-2.5 font-serif text-[22px] font-semibold">
                  {current.name}
                  {current.nameUr && (
                    <>
                      {' '}
                      <span lang="ur" dir="rtl" className="font-urdu text-base text-ink-3">
                        {current.nameUr}
                      </span>
                    </>
                  )}
                </h2>
                <ul className="border-y border-line">
                  <li>
                    <Link href={categoryHref(current.path)} onClick={close} className={ROW}>
                      <span className="min-w-0 flex-1 font-bold">{allOf(current.name)}</span>
                      <Count n={current.workCount} />
                      <Chevron />
                    </Link>
                  </li>
                  {current.children.map((sub) => (
                    <li key={sub.path}>
                      <Link href={categoryHref(sub.path)} onClick={close} className={ROW}>
                        <Name category={sub} />
                        <Count n={sub.workCount} />
                        <Chevron />
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
