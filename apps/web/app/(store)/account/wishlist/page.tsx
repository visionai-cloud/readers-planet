import type { Wishlist } from '@rp/shared/account';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  WishlistActions,
  WishlistEmptied,
  WishlistHeading,
  WishlistItem,
} from '@/components/store/account/wishlist-parts';
import { BookCard } from '@/components/store/book-card';
import { buttonVariants } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { accountGet } from '@/lib/account-server';
import { WISHLIST_HREF } from '@/lib/routes';
import { siteUrl } from '@/lib/site';

export const metadata: Metadata = { title: 'Wishlist', robots: { index: false, follow: false } };

/**
 * The books the customer keeps for later (design: Wishlist.dc.html), newest first, as cards with their price and
 * stock. Back-in-stock alerts wait for automatic messages.
 */
export default async function WishlistPage() {
  const { items } = await accountGet<Wishlist>('/wishlist', WISHLIST_HREF);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <WishlistHeading initial={items.length} />
        <WishlistActions cards={items} origin={siteUrl()} />
      </div>
      {items.length === 0 ? (
        <Empty className="border border-line bg-surface py-12">
          <EmptyHeader>
            <EmptyTitle className="text-lg font-bold">Your wishlist is empty</EmptyTitle>
            <EmptyDescription>Tap the heart on any book to keep it here for later.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link href="/books" className={buttonVariants()}>
              Browse books
            </Link>
          </EmptyContent>
        </Empty>
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-[repeat(auto-fill,minmax(190px,1fr))] lg:gap-x-6 lg:gap-y-9">
            {items.map((book, i) => (
              <WishlistItem key={book.slug} slug={book.slug}>
                <BookCard book={book} eager={i < 4} />
              </WishlistItem>
            ))}
          </ul>
          <WishlistEmptied />
        </>
      )}
    </>
  );
}
