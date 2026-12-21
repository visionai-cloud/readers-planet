import type { WorkCard } from '@rp/shared/catalog';
import Link from 'next/link';
import { BookCard } from '@/components/store/book-card';
import { buttonVariants } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import { WishlistEmptied, WishlistItem } from './wishlist-parts';

/** The wishlist's books as cards (the account's, or a guest's), or the way to start one. */
export function WishlistGrid({ items }: { items: WorkCard[] }) {
  if (items.length === 0) {
    return (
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
    );
  }
  return (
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
  );
}
