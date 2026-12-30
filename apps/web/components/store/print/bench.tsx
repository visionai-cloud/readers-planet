'use client';

import type { PrintSpec } from '@rp/shared/print';
import bench from '@/assets/art/print/bench.webp';
import stack from '@/assets/art/print/stack.webp';
import tools from '@/assets/art/print/tools.webp';
import { bookDims, drawBook, drawPile, drawSheet } from '@/lib/print-book';
import { useGlide } from '@/lib/use-glide';
import styles from './bench.module.css';
import { CoverWords, Marks } from './printed-book';

const WIDE = 660;
const TALL = 432;
/** Drawing units to a millimetre: the book and the rule on the bench are to one scale. */
const K = 0.95;
const BASE = 372;
const BOOK_X = 196;
const PILE_X = 446;

/**
 * The binder's bench: the book as it is chosen, to scale against the rule along the bench's edge, one of its inside
 * pages at its left, and the other copies in a pile at its right. It changes with every choice, and takes the title as
 * it is typed.
 */
export function Bench({ spec, title, className }: { spec: PrintSpec; title: string; className?: string }) {
  const dims = useGlide({ ...bookDims(spec) });
  const { marks, cover, words } = drawBook(dims, spec, { x: BOOK_X, base: BASE, k: K });
  const pile = drawPile(dims, spec, { x: PILE_X, base: BASE, k: K, room: 196 });
  return (
    <div className={className}>
      <div className={styles.bench}>
        <svg
          viewBox={`0 0 ${WIDE} ${TALL}`}
          role="img"
          aria-label="Drawing: your book as you have chosen it, on a bench"
        >
          <image href={bench.src} x="0" y={BASE - 20} width="660" height="78" />
          <image href={stack.src} x="20" y={BASE - 43} width="150" height="46" />
          <Marks marks={drawSheet(dims, spec, { x: 38, base: BASE - 40, k: K * 0.6 })} />
          {spec.copies === 1 && <image href={tools.src} x="536" y={BASE - 144} width="92" height="150" />}
          <Marks marks={pile.marks} />
          <Marks marks={marks} />
          <Rule />
          {spec.copies > 1 && (
            <g className={styles.count} transform={`translate(${PILE_X + (dims.w * K) / 2} ${pile.top - 14})`}>
              <text textAnchor="middle">{spec.copies.toLocaleString('en')} copies</text>
            </g>
          )}
        </svg>
        <CoverWords title={title.trim() || 'Your book'} box={words} coverWidth={cover.w} wide={WIDE} tall={TALL} />
      </div>
    </div>
  );
}

/** A rule let into the bench's front edge, in centimetres, from the book's left side. */
function Rule() {
  const cm = K * 10;
  const top = BASE + 14;
  return (
    <g className={styles.rule}>
      <rect x={BOOK_X - 8} y={top} width={cm * 22 + 16} height="21" rx="2.5" />
      {Array.from({ length: 23 }, (_, i) => (
        <path key={i} d={`M${(BOOK_X + i * cm).toFixed(1)} ${top + 1}v${i % 5 ? 5 : 8}`} />
      ))}
      {[0, 5, 10, 15, 20].map((n) => (
        <text key={n} x={BOOK_X + n * cm} y={top + 18.5} textAnchor="middle">
          {n}
          {n === 20 && ' cm'}
        </text>
      ))}
    </g>
  );
}
