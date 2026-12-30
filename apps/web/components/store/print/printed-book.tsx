import type { PrintSpec } from '@rp/shared/print';
import { bookDims, drawBook, titleSize, type Mark } from '@/lib/print-book';
import { inArabicScript } from '@/lib/script';
import { cn } from '@/lib/utils';
import styles from './printed-book.module.css';

/** The drawing's pieces, inside an <svg>. */
export const Marks = ({ marks }: { marks: Mark[] }) =>
  marks.map((m, i) => <path key={i} d={m.d} fill={m.c} opacity={m.o} />);

/** The title on a drawn cover: `box` is its place in a drawing `wide` by `tall`. */
export function CoverWords({
  title,
  box,
  coverWidth,
  wide,
  tall,
}: {
  title: string;
  box: { x: number; y: number; w: number; h: number };
  coverWidth: number;
  wide: number;
  tall: number;
}) {
  const urdu = inArabicScript(title);
  const percent = (n: number, of: number) => `${((n / of) * 100).toFixed(2)}%`;
  return (
    <div
      aria-hidden
      dir={urdu ? 'rtl' : undefined}
      className={styles.words}
      style={{
        left: percent(box.x, wide),
        top: percent(box.y, tall),
        width: percent(box.w, wide),
        height: percent(box.h, tall),
        fontSize: `${((coverWidth / wide) * 100 * titleSize(title)).toFixed(2)}cqw`,
      }}
    >
      <span lang={urdu ? 'ur' : undefined} className={cn(urdu && styles.urdu)}>
        {title}
      </span>
    </div>
  );
}

// Room for the largest and thickest book, so that books drawn side by side keep their sizes to each other.
const WIDE = 268;
const TALL = 330;

/** A printed book standing by itself, drawn from what was ordered. Decorative: its details are written beside it. */
export function PrintedBook({
  spec,
  title = 'Your book',
  className,
}: {
  spec: Pick<PrintSpec, 'size' | 'pages' | 'binding' | 'paper' | 'finish'>;
  title?: string;
  className?: string;
}) {
  const { marks, cover, words } = drawBook(bookDims(spec), spec, { x: 12, base: TALL - 6, k: 1 });
  return (
    <div aria-hidden className={cn(styles.book, className)}>
      <svg viewBox={`0 0 ${WIDE} ${TALL}`}>
        <Marks marks={marks} />
      </svg>
      <CoverWords title={title} box={words} coverWidth={cover.w} wide={WIDE} tall={TALL} />
    </div>
  );
}
