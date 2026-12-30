import type { PublicReview } from '@rp/shared/reviews';
import { cn } from '@/lib/utils';
import { ReviewCard } from './review-card';
import styles from './reviews.module.css';

/**
 * Reviews hanging from oak shelves, in the order given. `one`: a single shelf (the book page), which phones slide
 * sideways; else as many as they need, one under the other on phones.
 */
export function ReviewShelf({ reviews, one = false }: { reviews: PublicReview[]; one?: boolean }) {
  return (
    <ul className={cn(styles.shelf, one ? styles.one : styles.many)} data-count={reviews.length}>
      {reviews.map((r) => (
        <li key={r.id}>
          <ReviewCard review={r} cut={one} />
        </li>
      ))}
    </ul>
  );
}
