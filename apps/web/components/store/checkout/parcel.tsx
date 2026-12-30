import type { CSSProperties } from 'react';
import { BookCover } from '@/components/store/book-cover';
import { labelFit, labelLines, parcelBooks, type ParcelLabel } from '@/lib/parcel';
import { cn } from '@/lib/utils';
import styles from './parcel.module.css';

interface ParcelBook {
  slug: string;
  title: string;
  titleUr: string | null;
  coverPath: string | null;
  quantity: number;
}

const BLANKS = ['Name', 'House and street', 'Area and city', 'Mobile number'];

/**
 * The order as a parcel. At checkout it stands open with the books in it, and its label is written as the address is
 * typed; placing the order packs and closes it. On the order page it is closed (`short`: without the space the open
 * flap took) and stamped with how it is paid. A picture of what the page says in words, so screen readers get one line.
 */
export function Parcel({
  label,
  description,
  books = [],
  closed = false,
  short = false,
  gift = false,
  stamp,
  className,
}: {
  label: ParcelLabel;
  description: string;
  books?: ParcelBook[];
  closed?: boolean;
  short?: boolean;
  gift?: boolean;
  /** Two short lines. */
  stamp?: [string, string];
  className?: string;
}) {
  const lines = labelLines(label);
  const { size, cut } = labelFit(label);
  return (
    <div role="img" aria-label={description} className={cn(styles.scene, className)} data-short={short || undefined}>
      <div
        className={styles.parcel}
        data-closed={closed || undefined}
        data-gift={gift || undefined}
        data-stamped={stamp ? true : undefined}
      >
        <div className={cn(styles.layer, styles.flapOpen)} />
        <div className={cn(styles.layer, styles.inside)} />
        {parcelBooks(books).map((b, i) => (
          <div key={i} className={styles.book} style={{ '--x': b.x, '--n': i % 2, '--i': i } as CSSProperties}>
            <BookCover slug={b.slug} title={b.title} titleUr={b.titleUr} coverPath={b.coverPath} sizes="80px" />
          </div>
        ))}
        <div className={cn(styles.layer, styles.front)} />
        {gift && <div className={cn(styles.layer, styles.ribbon)} />}
        <div className={cn(styles.layer, styles.flapClosed)} />
        <div className={styles.seal} />
        <div className={cn(styles.layer, styles.labelPaper)} />
        <div
          className={styles.address}
          data-cut={cut || undefined}
          // Room between the lines while the letters are at their largest; none once they had to shrink.
          style={{ '--size': size, '--gap': size === 15 ? 1.5 : 0 } as CSSProperties}
        >
          {lines.map((text, i) =>
            text.trim() ? (
              <span key={i}>{text}</span>
            ) : (
              <span key={i} className={styles.blank}>
                {BLANKS[i]}
              </span>
            ),
          )}
        </div>
        {gift && <div className={cn(styles.layer, styles.bow)} />}
        {stamp && (
          <div className={styles.stamp}>
            <span>{stamp[0]}</span>
            <span>{stamp[1]}</span>
          </div>
        )}
      </div>
    </div>
  );
}
