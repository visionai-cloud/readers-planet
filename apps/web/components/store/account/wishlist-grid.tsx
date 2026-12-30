import type { WorkCard } from '@rp/shared/catalog';
import { BookCard } from '@/components/store/book-card';
import { WishlistItem } from './wishlist-parts';

/** The wishlist's books as cards: the account's, or a guest's. */
export function WishlistGrid({ items }: { items: WorkCard[] }) {
  return (
    <ul
      aria-label="Books on your wishlist"
      className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-[repeat(auto-fill,minmax(190px,1fr))] lg:gap-x-6 lg:gap-y-9"
    >
      {items.map((book, i) => (
        <WishlistItem key={book.slug} slug={book.slug}>
          <BookCard book={book} eager={i < 4} />
        </WishlistItem>
      ))}
    </ul>
  );
}
