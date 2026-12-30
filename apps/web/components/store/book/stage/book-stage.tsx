'use client';

import {
  BookOpenIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  Maximize2Icon,
  PlayIcon,
  RotateCwIcon,
  XIcon,
} from 'lucide-react';
import Image from 'next/image';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { BookCover } from '@/components/store/book-cover';
import { PageViewer } from '@/components/store/book/look-inside';
import { bookFaces, leavesOf, shownAt, spreadName } from '@/lib/book-pages';
import { lineEms } from '@/lib/contents';
import { coverUrl, fallbackCover } from '@/lib/covers';
import { boundOnRight } from '@/lib/edition';
import { samplePagesLabel, type LookInside } from '@/lib/look-inside';
import { cn } from '@/lib/utils';
import type { PagesProps } from './pages';
import styles from './stage.module.css';
import { turntable, type Turntable } from './turntable';

export interface StageBook {
  slug: string;
  title: string;
  titleUr: string | null;
  author?: string;
  publisher: string | null;
  coverPath: string | null;
  languageCode: string;
  hardcover: boolean;
  /** For the back: the start of the description. */
  blurb: string | null;
}

const CONTROL =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border-[1.5px] border-line-strong bg-surface px-3 text-[14.5px] font-bold whitespace-nowrap sm:px-4 sm:text-[15px] transition-[scale,background-color] duration-160 hover:bg-brand-soft active:scale-[.97] lg:min-h-12 lg:gap-[9px] lg:px-5 lg:text-[15.5px]';
const ICON = 'size-[19px] shrink-0 text-brand';
/** Narrow phones: three buttons with words fit in a row without their icons. */
const WORDED = `${ICON} max-[379px]:hidden`;
/** The spring needs about this long to bring the front round before the cover may open, in milliseconds. */
const ROUND = 380;

/**
 * The book on its page: it stands on a reading table, and turns when it is dragged or asked to show its back. With
 * sample pages it opens where it stands, and its pages turn; "Larger" shows one full size. It is drawn by the server at
 * rest: without script it is a picture, and Look inside leads to the sample pages further down.
 */
export function BookStage({ book, look }: { book: StageBook; look: LookInside | null }) {
  const right = boundOnRight(book.languageCode);
  const pages = look?.pages ?? [];
  const faces = useMemo(() => bookFaces(pages.length), [pages.length]);
  const leaves = leavesOf(faces);
  const photo = coverUrl(book.coverPath, process.env.COVERS_BASE_URL);
  const colours = photo ? null : fallbackCover(book.slug);

  const [side, setSide] = useState(0);
  const [touched, setTouched] = useState(false);
  const [open, setOpen] = useState(false);
  const [spread, setSpread] = useState(0);
  const [Pages, setPages] = useState<ComponentType<PagesProps> | null>(null);
  const [larger, setLarger] = useState<number | null>(null);

  const stage = useRef<HTMLElement>(null);
  const zone = useRef<HTMLDivElement>(null);
  const solid = useRef<HTMLDivElement>(null);
  const shade = useRef<HTMLDivElement>(null);
  const table = useRef<Turntable>(null);
  const next = useRef<HTMLButtonElement>(null);
  const lookLink = useRef<HTMLAnchorElement>(null);
  const back = side % 2 !== 0;

  const loadPages = useCallback(async () => {
    const { Pages } = await import('./pages');
    setPages(() => Pages);
  }, []);

  const openBook = async () => {
    if (open || !pages.length) return;
    if (!Pages) await loadPages();
    const t = table.current!;
    if (t.side() % 2 !== 0) {
      t.turnTo(t.side() + (t.side() > 0 ? -1 : 1));
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
        await new Promise((resolve) => setTimeout(resolve, ROUND));
    }
    setTouched(true);
    setSpread(0);
    setOpen(true);
    t.setOpen(true);
  };
  const closeBook = () => {
    setOpen(false);
    setSpread(0);
    table.current!.setOpen(false);
  };
  const turnPage = (by: number) => setSpread((s) => Math.max(0, Math.min(leaves, s + by)));
  const turnOver = () => {
    const t = table.current!;
    t.turnTo(t.side() + (back ? -1 : 1));
  };

  // What a hand on the book does, for the turntable, which is made once.
  const onwards = right ? -1 : 1;
  const hands = useRef({ tap: (_: 'left' | 'right') => {}, swipe: (_: 1 | -1) => {} });
  useEffect(() => {
    hands.current = {
      tap: (half) => {
        if (open) turnPage((half === 'right' ? 1 : -1) * onwards);
        else if (pages.length) void openBook();
        else turnOver();
      },
      // Pushing a page away to the left goes on in a book bound on the left.
      swipe: (way) => turnPage(-way * onwards),
    };
  });
  useEffect(() => {
    const t = turntable({
      stage: stage.current!,
      zone: zone.current!,
      book: solid.current!,
      shade: shade.current!,
      dir: right ? -1 : 1,
      onTurn: setSide,
      onDrag: () => setTouched(true),
      onTap: (half) => hands.current.tap(half),
      onSwipe: (way) => hands.current.swipe(way),
    });
    table.current = t;
    return () => t.destroy();
  }, [right]);

  // The buttons change with the book: focus goes to the ones that took their place.
  const was = useRef(false);
  useEffect(() => {
    if (open === was.current) return;
    was.current = open;
    (open ? next.current : lookLink.current)?.focus({ preventScroll: true });
  }, [open]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') closeBook();
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      turnPage((e.key === 'ArrowRight' ? 1 : -1) * onwards);
    }
  };
  const lookInside = (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    void openBook();
  };
  const shown = shownAt(faces, spread);
  const Previous = right ? ChevronRightIcon : ChevronLeftIcon;
  const Next = right ? ChevronLeftIcon : ChevronRightIcon;

  const edge = photo && (
    <span className={styles.edge}>
      <Image src={photo} alt="" fill sizes="64px" />
    </span>
  );
  const colour = colours ? ({ '--bg': colours.bg, '--fg': colours.fg } as CSSProperties) : undefined;

  return (
    <div>
      <section ref={stage} aria-label="The book" className={styles.stage} data-stage data-open={open || undefined}>
        <div aria-hidden className={styles.room}>
          <div className={styles.wall} />
          <div className={styles.table} />
          <div className={styles.lamp} />
          <div className={styles.pile} />
        </div>
        <div ref={zone} aria-hidden className={styles.zone}>
          <div ref={shade} className={styles.shade} />
          <div
            ref={solid}
            className={styles.book}
            style={colour}
            data-bound={right ? 'right' : 'left'}
            data-hard={book.hardcover || undefined}
            data-open={open || undefined}
          >
            <div className={cn(styles.face, styles.back)}>
              {edge}
              <div className={styles.backText}>
                <p dir="auto">{book.blurb ?? book.title}</p>
                <div className={styles.backFoot}>
                  Readers Planet
                  <span className={styles.bars} />
                </div>
              </div>
            </div>
            <div className={cn(styles.face, styles.spine)}>
              {edge}
              <div
                className={styles.lettering}
                style={{ '--title-ems': Math.max(1, lineEms(book.title)).toFixed(2) } as CSSProperties}
              >
                {right && book.titleUr ? (
                  <span lang="ur" dir="rtl">
                    {book.titleUr}
                  </span>
                ) : (
                  <span>{book.title}</span>
                )}
                <span>{book.author?.split(' ').at(-1)}</span>
              </div>
            </div>
            <div className={cn(styles.face, styles.fore)} />
            <div className={cn(styles.face, styles.top)} />
            <div className={cn(styles.face, styles.bottom)} />
            {Pages && (
              <Pages faces={faces} spread={spread} open={open} pages={pages} book={book} boundOnRight={right} />
            )}
            <div className={styles.cover}>
              <div className={cn(styles.face, styles.front)} data-front-cover>
                <BookCover
                  slug={book.slug}
                  title={book.title}
                  titleUr={book.titleUr}
                  author={book.author}
                  coverPath={book.coverPath}
                  sizes="(min-width: 1184px) 330px, (min-width: 1024px) 270px, 190px"
                  // The page's largest image: load it at once, ahead of the rest.
                  eager
                />
              </div>
              {pages.length > 0 && (
                <div className={cn(styles.face, styles.inside)}>
                  <div className={styles.bookplate}>This book belongs to</div>
                </div>
              )}
            </div>
          </div>
        </div>
        <p aria-hidden data-js-only className={styles.tip} data-gone={touched || undefined}>
          Drag to turn the book
        </p>
      </section>

      {open ? (
        <div
          role="group"
          aria-label="Pages"
          onKeyDown={onKeyDown}
          className="mt-2.5 flex items-center justify-center gap-2 lg:mt-[18px]"
        >
          <div className={cn('flex min-w-0 items-center gap-2', right && 'flex-row-reverse')}>
            <button
              type="button"
              aria-label="Previous pages"
              aria-disabled={spread === 0 || undefined}
              onClick={() => turnPage(-1)}
              className={cn(CONTROL, 'w-11 shrink-0 px-0 sm:px-0 aria-disabled:opacity-45 lg:w-12 lg:px-0')}
            >
              <Previous aria-hidden className={ICON} strokeWidth={2.3} />
            </button>
            <span
              aria-live="polite"
              className="min-w-[88px] text-center text-[15px] leading-tight font-semibold text-balance tabular-nums lg:min-w-[136px] lg:text-base"
            >
              {spreadName(faces, spread, pages)}
            </span>
            <button
              ref={next}
              type="button"
              aria-label="Next pages"
              aria-disabled={spread === leaves || undefined}
              onClick={() => turnPage(1)}
              className={cn(CONTROL, 'w-11 shrink-0 px-0 sm:px-0 aria-disabled:opacity-45 lg:w-12 lg:px-0')}
            >
              <Next aria-hidden className={ICON} strokeWidth={2.3} />
            </button>
          </div>
          <button
            type="button"
            // Waits for a page: the title page and the end are the book's own.
            aria-disabled={shown.length === 0 || undefined}
            onClick={() => shown.length > 0 && setLarger(shown[0]!)}
            className={cn(
              CONTROL,
              'shrink-0 max-xl:w-11 max-xl:px-0 sm:max-xl:px-0 lg:max-xl:w-12 aria-disabled:opacity-45',
            )}
          >
            <Maximize2Icon aria-hidden className={ICON} strokeWidth={2.1} />
            <span className="max-xl:sr-only">Larger</span>
          </button>
          <button
            type="button"
            onClick={closeBook}
            className={cn(CONTROL, 'shrink-0 max-lg:w-11 max-lg:px-0 sm:max-lg:px-0')}
          >
            <XIcon aria-hidden className={cn(ICON, 'lg:hidden')} strokeWidth={2.3} />
            <span className="max-lg:sr-only">Close the book</span>
          </button>
        </div>
      ) : (
        <div className="mt-2.5 flex items-center justify-center gap-2 lg:mt-[18px] lg:gap-2.5">
          <button type="button" data-js-only onClick={turnOver} className={CONTROL}>
            <RotateCwIcon aria-hidden className={WORDED} strokeWidth={2} />
            {back ? 'See the front' : 'See the back'}
          </button>
          {pages.length > 0 && (
            <a
              ref={lookLink}
              href="#look-inside"
              onClick={lookInside}
              onPointerEnter={() => void loadPages()}
              className={CONTROL}
            >
              <BookOpenIcon aria-hidden className={WORDED} strokeWidth={2} />
              Look inside<span className="sr-only">: {samplePagesLabel(pages.length)}</span>
            </a>
          )}
          {look?.video && (
            <a href="#look-inside" className={CONTROL}>
              <PlayIcon aria-hidden className={cn(WORDED, 'fill-current')} />
              Video<span className="sr-only">: the flip-through video</span>
            </a>
          )}
        </div>
      )}
      {/* A drag and a press need the script: without it, neither the tip nor the button is shown. */}
      <noscript>
        <style>{'[data-js-only] { display: none !important; }'}</style>
      </noscript>
      {larger !== null && look && (
        <PageViewer title={book.title} look={look} start={larger} onClose={() => setLarger(null)} />
      )}
    </div>
  );
}
