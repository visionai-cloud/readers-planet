import type { CSSProperties, Ref } from 'react';
import { EMBLEMS, FACES, type CaseBook } from '@/lib/bookcase';
import styles from './bookcase.module.css';

/** A book's drawn spine with its emblem and name: small on the shelf, big on the book in your hands. */
export function Spine({ book, ref }: { book: CaseBook; ref?: Ref<HTMLSpanElement> }) {
  const face = FACES[book.face]!;
  return (
    <span
      ref={ref}
      className={styles.spine}
      data-volume={book.volume || undefined}
      data-emblem={face.emblemY === null ? undefined : book.emblem}
      style={
        {
          '--x': `${face.x}px`,
          '--h': `${face.height}px`,
          '--emblem': EMBLEMS.indexOf(book.emblem),
          '--emblem-y': `${face.emblemY ?? 0}px`,
          '--lettering': `calc(${book.size}px * var(--kt, 1))`,
        } as CSSProperties
      }
    >
      <span className={styles.names}>
        <span className={styles.name}>{book.name}</span>
        {book.volume && book.nameUr && (
          <span lang="ur" dir="rtl" className={styles.urdu}>
            {book.nameUr}
          </span>
        )}
      </span>
      {book.footUr && (
        <span lang="ur" dir="rtl" className={styles.foot}>
          {book.footUr}
        </span>
      )}
    </span>
  );
}
