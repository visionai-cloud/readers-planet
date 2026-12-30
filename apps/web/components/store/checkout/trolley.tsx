'use client';

import type { QuoteLine } from '@rp/shared/checkout';
import { useEffect, useState, type CSSProperties } from 'react';
import { BookCover } from '@/components/store/book-cover';
import { onTrolley, trolleyPlace, type OnTrolley } from '@/lib/trolley';
import { cn } from '@/lib/utils';
import styles from './trolley.module.css';

type Book = Pick<QuoteLine, 'slug' | 'title' | 'titleUr' | 'coverPath' | 'quantity'> & { id: string };

/** Where the shelves are, in the drawing's units. */
const SHELF = { upper: 154, lower: 270 };
/** The gaps on an empty trolley: left, foot, width and height. */
const GAPS = [
  [112, 155, 40, 76],
  [160, 155, 52, 88],
  [330, 155, 44, 70],
  [382, 155, 36, 84],
  [190, 271, 48, 80],
  [246, 271, 38, 70],
  [440, 271, 50, 86],
];
const GONE_MS = 260;
const box = (values: Record<string, number>) => values as CSSProperties;

/**
 * The shopper's books on the library's trolley: it rolls in when the cart opens and off when they check out; a book
 * added is set down on it, one taken out rises off it, and the one pointed at in the list lifts a little. A picture
 * of the list beside it, so screen readers get one line.
 */
export function Trolley({
  lines,
  ready,
  lifted,
  leaving = false,
  className,
}: {
  lines: QuoteLine[];
  /** The cart has loaded: until then the trolley is neither full nor empty. */
  ready: boolean;
  /** The edition of the book to lift. */
  lifted: string | null;
  leaving?: boolean;
  className?: string;
}) {
  const [books, setBooks] = useState<OnTrolley<Book>[]>([]);
  const key = JSON.stringify(lines.map((l) => [l.editionId, l.quantity]));
  useEffect(() => {
    setBooks((before) =>
      onTrolley(
        before,
        lines.map((l) => ({ ...l, id: l.editionId })),
      ),
    );
    const t = setTimeout(() => setBooks((b) => b.filter((x) => !x.leaving)), GONE_MS);
    return () => clearTimeout(t);
    // `key` stands for the lines: a re-priced cart moves no books.
  }, [key]);

  const count = lines.reduce((n, l) => n + l.quantity, 0);
  const standing = books.filter((b) => !b.leaving);
  const words = `${count} ${count === 1 ? 'book' : 'books'}`;
  return (
    <div
      role="img"
      aria-label={
        !ready || count
          ? `Drawing: a wooden library trolley${count ? ` carrying your ${words}` : ''}`
          : 'Drawing: an empty wooden library trolley'
      }
      className={cn(styles.scene, className)}
    >
      <div className={styles.wall} />
      <div className={styles.floor} />
      <div className={styles.trolley} data-leaving={leaving || undefined}>
        <div className={styles.wheel} style={box({ '--at': 78 })} />
        <div className={styles.wheel} style={box({ '--at': 530 })} />
        <div className={styles.back} />
        {ready &&
          count === 0 &&
          GAPS.map(([x, y, w, h]) => (
            <div key={x} className={styles.gap} style={box({ '--x': x!, '--y': y!, '--w': w!, '--h': h! })} />
          ))}
        {books.map((b, i) => {
          // One on its way off keeps no place: it goes up from the end of the row.
          const place = trolleyPlace(Math.min(i, 11), Math.max(standing.length, Math.min(i, 11) + 1));
          return (
            <div
              key={b.id}
              className={styles.book}
              data-leaving={b.leaving || undefined}
              data-lifted={(b.id === lifted && !b.leaving) || undefined}
              style={box({ '--x': place.x, '--y': SHELF[place.shelf], '--n': i })}
            >
              <div className={styles.cover} data-copies={Math.min(4, b.quantity)}>
                <BookCover slug={b.slug} title={b.title} titleUr={b.titleUr} coverPath={b.coverPath} sizes="80px" />
              </div>
            </div>
          );
        })}
        <div className={styles.front} />
        {count > 0 && (
          <div className={styles.tag}>
            <b>{count}</b>
            {count === 1 ? 'book' : 'books'}
          </div>
        )}
      </div>
    </div>
  );
}
