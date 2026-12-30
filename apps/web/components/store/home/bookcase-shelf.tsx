'use client';

import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import { departmentAt, FACES, type CaseBook } from '@/lib/bookcase';
import { bookCount } from '@/lib/categories';
import { categoryHref } from '@/lib/routes';
import { cn } from '@/lib/utils';
import styles from './bookcase.module.css';
import type { HeldBookProps } from './held-book';
import { Spine } from './spine';

/** How long to rest on a spine before its book comes down; longer when another book is already out. */
const REST = 110;
const REST_TO_SWAP = 220;
/** How long the pointer may be off both the shelf and the book before the book goes back. */
const LINGER = 320;
/** A pointer that wasn't moved, but had the page scroll under it, isn't pointing at anything. */
const REAL_MOVE = 6;

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const shelfId = (path: string) => `world-${path}`;

/** Where the shelf was left, so Back finds it there. */
let leftAt = 0;

/** The book taken off the shelf: which, from where, and what it is doing. */
interface Held {
  index: number;
  spine: HTMLElement;
  touch: boolean;
  /** On its way back to the shelf. */
  back: boolean;
  /** Opening, and then on to its category. */
  open: boolean;
}

/**
 * The bookcase itself. Without its script, a row of links that scrolls sideways. With it, pointing at a spine takes
 * the book down (held-book.tsx, loaded once the shelf is near); clicking opens it, turns its pages and goes to the
 * category. A tap takes it down with an Open button. People who turn motion off go straight there.
 */
export function BookcaseShelf({ books }: { books: CaseBook[] }) {
  const router = useRouter();
  const [leaving, startLeaving] = useTransition();
  const [chosen, setChosen] = useState<string | null>(null);
  const [held, setHeld] = useState<Held | null>(null);
  const [HeldBook, setHeldBook] = useState<React.ComponentType<HeldBookProps> | null>(null);
  const [at, setAt] = useState({ department: 0, start: true, end: false });

  const box = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLUListElement>(null);
  const chips = useRef<HTMLElement>(null);
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined);
  const linger = useRef<ReturnType<typeof setTimeout>>(undefined);
  const mouse = useRef({ x: NaN, y: NaN, still: true, over: -1 });
  const touch = useRef(false);
  /** The department just asked for: lit even where the shelf ends before it can reach the left edge. */
  const asked = useRef<number | null>(null);

  const volumes = books.flatMap((b, i) => (b.volume ? [{ ...b, index: i }] : []));
  const spineOf = (index: number) => row.current!.children[index] as HTMLElement;

  // Which department is showing, and whether there is more shelf either way.
  const mark = useCallback(() => {
    const s = scroller.current!;
    const starts = [...row.current!.querySelectorAll<HTMLElement>(`.${styles.volume}`)].map(
      (li) => li.offsetLeft + row.current!.offsetLeft,
    );
    const next = {
      department: asked.current ?? departmentAt(starts, s.scrollLeft + s.clientWidth * 0.3),
      start: s.scrollLeft < 4,
      end: s.scrollLeft + s.clientWidth > s.scrollWidth - 4,
    };
    setAt((was) =>
      was.department === next.department && was.start === next.start && was.end === next.end ? was : next,
    );
  }, []);

  useLayoutEffect(() => {
    if (leftAt) scroller.current!.scrollLeft = leftAt;
  }, []);

  // As the shelf comes near: load the book that comes down, and let the spines settle the first time they are seen.
  useEffect(() => {
    let idle: number | undefined;
    let quiet: ReturnType<typeof setTimeout> | undefined;
    let settled: ReturnType<typeof setTimeout> | undefined;
    const load = () =>
      void import('./held-book').then((m) => {
        m.preload();
        setHeldBook(() => m.HeldBook);
      });
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry!.isIntersecting) return;
        near.disconnect();
        mark();
        if ('requestIdleCallback' in window) idle = window.requestIdleCallback(load, { timeout: 2000 });
        else quiet = setTimeout(load, 300);
      },
      { rootMargin: '300px' },
    );
    near.observe(box.current!);

    const spines = row.current!;
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (entry!.isIntersecting) {
          seen.disconnect();
          if (spines.dataset.arrival !== 'waiting') return;
          spines.dataset.arrival = 'settling';
          settled = setTimeout(() => delete spines.dataset.arrival, 1400);
        } else if (!calm()) spines.dataset.arrival = 'waiting';
      },
      { threshold: 0.15 },
    );
    seen.observe(box.current!);
    return () => {
      near.disconnect();
      seen.disconnect();
      if (idle !== undefined) window.cancelIdleCallback(idle);
      clearTimeout(quiet);
      clearTimeout(settled);
      delete spines.dataset.arrival;
    };
  }, [mark]);

  // The lit department stays in view in its row (phones).
  useEffect(() => {
    const list = chips.current!;
    if (list.scrollWidth <= list.clientWidth) return;
    const chip = list.children[at.department] as HTMLElement;
    list.scrollTo({ left: chip.offsetLeft - 16, behavior: calm() ? 'auto' : 'smooth' });
  }, [at.department]);

  const putBack = useCallback(() => {
    clearTimeout(rest.current);
    setHeld((h) => (h && !h.open && !h.back ? { ...h, back: true } : h));
  }, []);
  const putBackSoon = useCallback(() => {
    clearTimeout(linger.current);
    linger.current = setTimeout(putBack, LINGER);
  }, [putBack]);
  const keep = useCallback(() => {
    clearTimeout(linger.current);
    clearTimeout(rest.current);
  }, []);
  useEffect(() => keep, [keep]);

  const take = (index: number, how: Partial<Held> = {}) => {
    keep();
    setHeld((h) => {
      if (h?.open) return h;
      return { index, spine: spineOf(index), touch: false, back: false, open: false, ...how };
    });
  };

  const go = useCallback(
    (index: number) => {
      leftAt = scroller.current!.scrollLeft;
      setChosen(books[index]!.path);
      startLeaving(() => router.push(categoryHref(books[index]!.path)));
    },
    [books, router],
  );

  // A book in a mouse's hand goes back when the page moves, or on Escape. (On touch it is a dialog, with its own Close.)
  const out = held !== null;
  useEffect(() => {
    const scrolled = () => {
      mouse.current.still = true;
      mouse.current.over = -1;
      clearTimeout(rest.current);
      if (!touch.current) putBack();
    };
    const row = scroller.current!;
    const onShelf = () => {
      scrolled();
      mark();
    };
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && putBack();
    window.addEventListener('scroll', scrolled, { passive: true });
    row.addEventListener('scroll', onShelf, { passive: true });
    if (out) document.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('scroll', scrolled);
      row.removeEventListener('scroll', onShelf);
      document.removeEventListener('keydown', escape);
    };
  }, [out, putBack, mark]);

  const indexUnder = (target: EventTarget) => {
    const li = (target as Element).closest('li');
    return li ? [...row.current!.children].indexOf(li) : -1;
  };

  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch' || !HeldBook) return;
    // A screen with both: the mouse is in use now.
    touch.current = false;
    const m = mouse.current;
    if (m.still) {
      if (Number.isNaN(m.x)) Object.assign(m, { x: e.clientX, y: e.clientY });
      if (Math.hypot(e.clientX - m.x, e.clientY - m.y) < REAL_MOVE) return;
      m.still = false;
    }
    Object.assign(m, { x: e.clientX, y: e.clientY });
    const over = indexUnder(e.target);
    if (over === m.over) return;
    m.over = over;
    clearTimeout(rest.current);
    if (over >= 0) rest.current = setTimeout(() => take(over), held ? REST_TO_SWAP : REST);
  };
  const onPointerLeave = () => {
    mouse.current.over = -1;
    clearTimeout(rest.current);
    if (held && !held.touch) putBackSoon();
  };

  const onClick = (e: MouseEvent) => {
    const link = (e.target as Element).closest('a');
    // A new tab or window is the browser's business.
    if (!link || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const index = indexUnder(link);
    if (held?.open || leaving) return;
    if (!HeldBook || calm()) go(index);
    // `detail` is 0 for the keyboard: Enter opens the book on a phone with a keyboard, too.
    else if (touch.current && e.detail > 0) take(index, { touch: true });
    else take(index, { open: true });
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step || e.metaKey || e.ctrlKey || e.altKey) return;
    const next = row.current!.children[indexUnder(e.target) + step];
    if (!next) return;
    e.preventDefault();
    next.querySelector('a')!.focus();
  };

  const scrollShelf = (left: number, by: 'scrollBy' | 'scrollTo') =>
    scroller.current![by]({ left, behavior: calm() ? 'auto' : 'smooth' });
  const byHand = () => {
    asked.current = null;
  };
  const toDepartment = (e: MouseEvent, department: number, index: number) => {
    e.preventDefault();
    asked.current = department;
    // Now, for a shelf that is already as far as it goes.
    mark();
    const pad = parseFloat(getComputedStyle(scroller.current!).scrollPaddingLeft);
    scrollShelf(spineOf(index).offsetLeft + row.current!.offsetLeft - pad, 'scrollTo');
  };

  return (
    <>
      <div className="mb-5 flex items-center gap-4 lg:mx-auto lg:mb-6 lg:max-w-[1280px] lg:px-8">
        <nav
          ref={chips}
          aria-label="Jump to a department"
          className="relative flex min-w-0 flex-1 gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] lg:-mx-1 lg:px-1 [&::-webkit-scrollbar]:hidden"
        >
          {volumes.map((v, i) => (
            <a
              key={v.path}
              href={`#${shelfId(v.path)}`}
              aria-current={at.department === i || undefined}
              onClick={(e) => toDepartment(e, i, v.index)}
              className="inline-flex min-h-11 flex-none items-center rounded-full border border-line-strong/60 bg-surface px-4 text-[14.5px] font-semibold transition-[background-color,scale] hover:bg-brand-soft active:scale-[.97] aria-[current=true]:border-brand aria-[current=true]:bg-brand aria-[current=true]:text-surface"
            >
              {v.name}
            </a>
          ))}
        </nav>
        <div className={cn('hidden gap-2 lg:flex', at.start && at.end && 'invisible')}>
          {(['left', 'right'] as const).map((way) => {
            const off = way === 'left' ? at.start : at.end;
            const Icon = way === 'left' ? ChevronLeftIcon : ChevronRightIcon;
            return (
              <button
                key={way}
                type="button"
                aria-label={`Move the shelf ${way}`}
                aria-disabled={off || undefined}
                onClick={() => {
                  byHand();
                  scrollShelf(scroller.current!.clientWidth * (way === 'left' ? -0.8 : 0.8), 'scrollBy');
                }}
                className="grid size-11 place-items-center rounded-full border border-line-strong/60 bg-surface transition-[background-color,scale,opacity] hover:bg-brand-soft active:scale-[.97] aria-disabled:cursor-default aria-disabled:bg-surface aria-disabled:opacity-40"
              >
                <Icon aria-hidden className="size-5" strokeWidth={2} />
              </button>
            );
          })}
        </div>
      </div>

      <div ref={box} className={styles.case}>
        <div ref={scroller} className={styles.scroller} onWheel={byHand} onPointerDown={byHand} onKeyDown={byHand}>
          <div className={styles.track}>
            <ul
              ref={row}
              className={styles.row}
              onPointerDown={(e) => (touch.current = e.pointerType === 'touch')}
              onPointerMove={onPointerMove}
              onPointerEnter={() => clearTimeout(linger.current)}
              onPointerLeave={onPointerLeave}
              onClick={onClick}
              onKeyDown={onKeyDown}
            >
              {books.map((b, i) => (
                <ShelfBook
                  key={b.path}
                  book={b}
                  order={i}
                  out={held?.index === i}
                  pending={leaving && !held && chosen === b.path}
                />
              ))}
            </ul>
            <div aria-hidden className={styles.board} />
          </div>
        </div>
        <div aria-hidden className={styles.fades} />
      </div>

      {held && HeldBook && (
        <HeldBook
          book={books[held.index]!}
          spine={held.spine}
          touch={held.touch}
          back={held.back}
          open={held.open}
          leaving={leaving}
          onOpen={() => setHeld((h) => h && { ...h, open: true, back: false })}
          onOpened={() => go(held.index)}
          onPutBack={putBack}
          onGone={() => setHeld((h) => (h?.back ? null : h))}
          onHold={keep}
          onLetGo={putBackSoon}
        />
      )}
    </>
  );
}

const ShelfBook = memo(function ShelfBook({
  book,
  order,
  out,
  pending,
}: {
  book: CaseBook;
  order: number;
  out: boolean;
  pending: boolean;
}) {
  const face = FACES[book.face]!;
  return (
    <li
      id={book.volume ? shelfId(book.path) : undefined}
      data-out={out || undefined}
      className={cn(styles.book, book.volume && styles.volume, book.lean && styles.leaning)}
      style={{ '--w': `${face.width}px`, '--h': `${face.height}px`, '--n': order % 26 } as CSSProperties}
    >
      {/* A plain link, not <Link>: the row handles every click, and eighty links that each watch the screen and fetch
          ahead would cost phones more than the shelf itself. */}
      <a href={categoryHref(book.path)} className={styles.link} data-pending={pending || undefined}>
        <Spine book={book} />
        <span className="sr-only">
          {' '}
          {book.volume ? '' : `in ${book.department}, `}
          {bookCount(book.count)}
        </span>
      </a>
    </li>
  );
});
