import { starsWidth } from '@/lib/reviews';
import { cn } from '@/lib/utils';
import styles from './reviews.module.css';

/** Five drawn stars, filled as far as the rating. For show: the rating is always in words beside it (`starWords`). */
export const Stars = ({ rating, className }: { rating: number; className?: string }) => (
  <span aria-hidden className={cn(styles.stars, className)}>
    <span style={{ width: starsWidth(rating) }} />
  </span>
);
