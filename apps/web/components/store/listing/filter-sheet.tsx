'use client';

import { SlidersHorizontalIcon } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { ListingForm } from './listing-form';

const count = new Intl.NumberFormat('en');

/**
 * Filters on phones: a bottom sheet over the results. Ticking a box applies it at once, so the counts and the button's
 * total update while the sheet stays open; the button closes it.
 */
export function FilterSheet({
  action,
  formKey,
  activeCount,
  total,
  clearHref,
  children,
}: {
  action: string;
  formKey: string;
  activeCount: number;
  total: number;
  clearHref: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        data-js-only
        className={buttonVariants({ variant: 'outline', className: 'h-[46px] border-input px-[18px] text-[15.5px]' })}
      >
        <SlidersHorizontalIcon aria-hidden className="size-[18px]" />
        Filter
        {activeCount > 0 && (
          <span className="inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-brand px-1.5 text-[13px] text-surface">
            {activeCount}
            <span className="sr-only"> applied</span>
          </span>
        )}
      </SheetTrigger>
      <SheetContent side="bottom">
        <div aria-hidden className="mx-auto mt-2 h-[5px] w-10 shrink-0 rounded-full bg-line-strong" />
        <div className="flex min-h-12 shrink-0 items-center border-b border-line pr-14 pl-4">
          <SheetTitle>Filter</SheetTitle>
        </div>
        <ListingForm
          stateKey={formKey}
          action={action}
          onApplied={() => setOpen(false)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">{children}</div>
          <div className="flex shrink-0 gap-2.5 border-t border-line px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
            <Link
              href={clearHref}
              onClick={() => setOpen(false)}
              className={buttonVariants({ variant: 'outline', className: 'flex-1' })}
            >
              Clear all
            </Link>
            <button type="submit" className={buttonVariants({ className: 'flex-[2]' })}>
              Show {count.format(total)} {total === 1 ? 'book' : 'books'}
            </button>
          </div>
        </ListingForm>
      </SheetContent>
    </Sheet>
  );
}
