import type { WorkCard } from '@rp/shared/catalog';
import { BookCard } from '@/components/store/book-card';
import { WishlistItem } from './wishlist-parts';

/** The wishlist's books on their shelves: the account's, or a guest's. */
export function WishlistGrid({ items }: { items: WorkCard[] }) {
  return (
    <ul
      aria-label="Books on your wishlist"
      className="-mx-1.5 grid grid-cols-2 gap-y-9 [--shelf-pad:10px] sm:grid-cols-3 lg:mx-0 lg:grid-cols-[repeat(auto-fill,minmax(212px,1fr))] lg:gap-y-11 lg:[--shelf-pad:13px]"
    >
      {items.map((book, i) => (
        <WishlistItem key={book.slug} slug={book.slug}>
          <BookCard book={book} eager={i < 4} onBoard />
        </WishlistItem>
      ))}
    </ul>
  );
}
