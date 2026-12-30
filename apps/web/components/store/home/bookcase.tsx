import type { CategoryNode } from '@rp/shared/catalog';
import { ShelfHeading } from '@/components/store/shelf';
import { bookcase } from '@/lib/bookcase';
import { CATEGORIES_HREF } from '@/lib/routes';
import { BookcaseShelf } from './bookcase-shelf';

/**
 * "Pick a world": the whole category tree as a bookcase, spine out. A department is a thick rose volume with its
 * shelves beside it; every spine is a link to its category.
 */
export function Bookcase({ categories }: { categories: CategoryNode[] }) {
  if (categories.length === 0) return null;
  return (
    <section aria-labelledby="worlds" className="below-fold pt-12 lg:pt-20">
      <div className="lg:mx-auto lg:max-w-[1280px] lg:px-8">
        <ShelfHeading
          id="worlds"
          title="Pick a world"
          note={
            <>
              Every shelf in the store, spine out.{' '}
              <span className="[@media(hover:none)]:hidden">
                Point at a book to take it down, then click it to open it.
              </span>
              <span className="hidden [@media(hover:none)]:inline">Tap a book to take it down.</span>
            </>
          }
          href={CATEGORIES_HREF}
        />
      </div>
      <BookcaseShelf books={bookcase(categories)} />
    </section>
  );
}
