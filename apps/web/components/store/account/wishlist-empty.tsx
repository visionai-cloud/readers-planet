import Link from 'next/link';
import type { ReactNode } from 'react';
import { EmptyPage, EmptyText } from '@/components/store/empty/empty-page';
import { HeartBook } from '@/components/store/empty/scenes';
import { buttonVariants } from '@/components/ui/button';

/** A wishlist with no books on it: how to start one. `children`: more ways on, under the button. */
export function WishlistEmpty({ inset, children }: { inset?: boolean; children?: ReactNode }) {
  return (
    <EmptyPage title="Your wishlist is empty" drawing={<HeartBook />} inset={inset}>
      <EmptyText>Tap the heart on any book to keep it here for later.</EmptyText>
      <Link href="/books" className={buttonVariants({ className: 'mt-[22px] h-[52px] px-6 lg:mt-7' })}>
        Browse books
      </Link>
      {children}
    </EmptyPage>
  );
}
