import type { CSSProperties, ReactNode } from 'react';
import tornBook from '@/assets/art/empty/torn-book.webp';
import { cn } from '@/lib/utils';
import styles from './scenes.module.css';

// The drawings of pages with nothing on them, in the home page's hand. Layers of pictures moved by styles alone: they
// work before any script runs, and rest after one play.

const box = (values: Record<string, string | number>) => values as CSSProperties;

function Scene({ tall, label, children }: { tall: number; label: string; children: ReactNode }) {
  return (
    <div role="img" aria-label={`Drawing: ${label}`} className={styles.scene} style={box({ '--tall': tall })}>
      {children}
    </div>
  );
}

/** Where each small heart comes to rest: x, y, size, lean, and whether it is a rose one. */
const HEARTS: [number, number, number, string, boolean][] = [
  [279, 175, 32, '-8deg', true],
  [400, 141, 24, '10deg', false],
  [307, 106, 36, '6deg', true],
  [370, 72, 28, '12deg', false],
  [317, 36, 26, '-10deg', false],
];

/** The empty wishlist. */
export function HeartBook() {
  return (
    <Scene tall={400} label="an open book whose pages curl into a heart">
      <div className={cn(styles.layer, styles.heartBook)} />
      <div className={cn(styles.layer, styles.heartPages)} />
      {HEARTS.map(([x, y, size, lean, rose], n) => (
        <div
          key={n}
          className={cn(styles.layer, styles.heart)}
          data-rose={rose || undefined}
          style={box({ '--x': x, '--y': y, '--size': size, '--lean': lean, '--n': n })}
        />
      ))}
    </Scene>
  );
}

const ShelfWithGap = () => (
  <>
    <div className={cn(styles.layer, styles.shelf)} />
    <div className={styles.gap}>?</div>
  </>
);

/** A search that found nothing. */
export function GapInShelf() {
  return (
    <Scene tall={280} label="a magnifying glass over a gap in a row of books">
      <ShelfWithGap />
      <div className={styles.moving}>
        <div className={styles.lens}>
          <div className={styles.larger}>
            <ShelfWithGap />
          </div>
        </div>
        <div className={cn(styles.layer, styles.glass)} />
      </div>
    </Scene>
  );
}

/** The largest picture of TornPage, to ask for early. Not from (store)/not-found.tsx: Next.js sends that with every page. */
export const TORN_BOOK = tornBook.src;

/** A page that isn't there. */
export function TornPage() {
  return (
    <Scene tall={590} label="someone on a ladder reaching for page 404, torn out of a giant book">
      <div className={cn(styles.layer, styles.book)} />
      <svg viewBox="0 0 640 590" className={styles.hole}>
        <path d="M158 158C224 142 306 146 362 170L362 526C306 512 224 512 155 526Z" />
      </svg>
      <div className={cn(styles.layer, styles.ladder)} />
      <div className={styles.leaf}>
        <div className={cn(styles.layer, styles.page)} />
        <div className={cn(styles.layer, styles.pageAway)} />
      </div>
      <div className={cn(styles.layer, styles.climber)} />
    </Scene>
  );
}
