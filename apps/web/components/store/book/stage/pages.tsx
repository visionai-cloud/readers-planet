'use client';

import Image from 'next/image';
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { leavesOf, type Face } from '@/lib/book-pages';
import type { LookInsidePage } from '@/lib/look-inside';
import { cn } from '@/lib/utils';
import type { StageBook } from './book-stage';
import styles from './pages.module.css';

export interface PagesProps {
  faces: Face[];
  /** How many leaves are turned. */
  spread: number;
  open: boolean;
  pages: LookInsidePage[];
  book: StageBook;
  boundOnRight: boolean;
}

/** A leaf is three strips joined edge to edge, so it can bend while it turns. */
const STRIPS = 3;
const TURN_MS = 640;

/**
 * What is between the covers of the book on its page: the title page, the sample pages staff added, and the end of the
 * sample. Two leaves either side of where it is open are in place; pages further off aren't fetched yet.
 */
export function Pages({ faces, spread, open, pages, book, boundOnRight: right }: PagesProps) {
  const leaves = leavesOf(faces);
  const dir = right ? -1 : 1;
  const root = useRef<HTMLDivElement>(null);

  // The strips of the leaf that has just started to turn.
  const was = useRef(spread);
  useEffect(() => {
    const by = spread - was.current;
    was.current = spread;
    if (Math.abs(by) !== 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const leaf = root.current!.querySelector(`[data-leaf="${by > 0 ? spread - 1 : spread}"]`);
    leaf?.querySelectorAll('[data-strip]').forEach((strip, k) => {
      if (k === 0) return;
      strip.animate(
        [
          { transform: 'rotateY(0deg)' },
          { transform: `rotateY(${(k === 1 ? 13 : 17) * dir * by}deg)`, offset: 0.42 },
          { transform: `rotateY(${-4 * dir * by}deg)`, offset: 0.82 },
          { transform: 'rotateY(0deg)' },
        ],
        { duration: TURN_MS + 50 },
      );
    });
  }, [spread, dir]);

  const page = (face: Face) => <Page face={face} pages={pages} book={book} right={right} />;
  /** Leaves lie on each other: a little apart, however many there are. */
  const gap = Math.min(0.7, 6 / leaves);
  const lift = Math.min(1.1, 8 / leaves);

  return (
    <div
      ref={root}
      className={styles.pages}
      data-bound={right ? 'right' : 'left'}
      data-open={open || undefined}
      style={{ '--turn-ms': `${TURN_MS}ms` } as CSSProperties}
    >
      <div className={styles.board} />
      <div className={cn(styles.last, styles.paper)}>{page(faces.at(-1)!)}</div>
      <div className={styles.leaves}>
        {Array.from({ length: leaves }, (_, i) => {
          if (i < spread - 2 || i > spread + 1) return null;
          const turned = i < spread;
          return (
            <div
              key={i}
              data-leaf={i}
              className={styles.leaf}
              style={{
                translate: `0 0 ${(leaves - i) * gap}px`,
                transform: `rotateY(${turned ? -(178 - i * lift) * dir : 0}deg)`,
              }}
            >
              <Strips front={page(faces[i * 2]!)} back={page(faces[i * 2 + 1]!)} right={right} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Strips({ front, back, right, k = 0 }: { front: ReactNode; back: ReactNode; right: boolean; k?: number }) {
  // Counted from the spine, which is where a leaf's first strip is hinged.
  const from = STRIPS - 1 - k;
  return (
    <div data-strip className={styles.strip}>
      <div className={styles.slice}>
        <div className={styles.paper} data-gutter={right ? 'right' : 'left'} style={at(right ? from : k)}>
          {front}
        </div>
      </div>
      <div className={cn(styles.slice, styles.reverse)}>
        <div className={styles.paper} data-gutter={right ? 'left' : 'right'} style={at(right ? k : from)}>
          {back}
        </div>
      </div>
      {k < STRIPS - 1 && <Strips front={front} back={back} right={right} k={k + 1} />}
    </div>
  );
}
const at = (slice: number) => ({ '--slice': slice }) as CSSProperties;

function Page({ face, pages, book, right }: { face: Face; pages: LookInsidePage[]; book: StageBook; right: boolean }) {
  if (typeof face === 'number')
    return (
      <Image
        src={pages[face]!.src}
        alt=""
        fill
        sizes="(min-width: 1024px) 370px, 50vw"
        loading="eager"
        className="object-contain"
      />
    );
  if (face === 'title')
    return (
      <div className={styles.titlePage}>
        {right && book.titleUr ? (
          <strong lang="ur" dir="rtl">
            {book.titleUr}
          </strong>
        ) : (
          <strong>{book.title}</strong>
        )}
        <span className={styles.planet} />
        <span>{book.author}</span>
        <small>{book.publisher}</small>
      </div>
    );
  if (face === 'end')
    return (
      <div className={styles.end}>
        <strong>The sample ends here</strong>
        <span>The rest is waiting on our shelf.</span>
      </div>
    );
  return null;
}
