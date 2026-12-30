'use client';

import { XIcon } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import coverDepartment from '@/assets/art/bookcase/cover-department.webp';
import coverShelf from '@/assets/art/bookcase/cover-shelf.webp';
import endpaper from '@/assets/art/bookcase/endpaper.webp';
import pageChapter from '@/assets/art/bookcase/page-chapter.webp';
import pageLeft from '@/assets/art/bookcase/page-left.webp';
import pageRight from '@/assets/art/bookcase/page-right.webp';
import { coverScale, EMBLEMS, FACES, type CaseBook } from '@/lib/bookcase';
import { bookCount } from '@/lib/categories';
import { categoryHref } from '@/lib/routes';
import { cn } from '@/lib/utils';
import { DepartmentIcon } from './department-icon';
import styles from './held-book.module.css';
import { Spine } from './spine';

export interface HeldBookProps {
  book: CaseBook;
  /** Where it stands on the shelf: it flies out of there and back into it. */
  spine: HTMLElement;
  /** Taken down with a finger: a dialog with Open and Close, instead of following the mouse. */
  touch: boolean;
  back: boolean;
  open: boolean;
  /** Its category is on its way. */
  leaving: boolean;
  onOpen: () => void;
  /** The pages have turned and a white page covers the screen: time to go to the category. */
  onOpened: () => void;
  onPutBack: () => void;
  onGone: () => void;
  /** The mouse is on the book: keep it. And off it again. */
  onHold: () => void;
  onLetGo: () => void;
}

const IN_OUT = 'cubic-bezier(.645,.045,.355,1)';
const TURN = 'cubic-bezier(.5,.05,.3,1)';
const OUT_MS = 660;
const BACK_MS = 340;
const GROW_MS = 460;

// The pages that turn: each a few strips of paper joined edge to edge, so it bends on its way over.
const LEAVES = 6;
const STRIPS = 3;
const LEAF_MS = 640;
const FIRST_LEAF = 430;
const NEXT_LEAF = 165;

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (n: number) => Math.max(-1, Math.min(1, n));

/** Fetches the book's pictures (the same files its styles use), so the first one to come down isn't blank. */
export function preload() {
  for (const { src } of [coverShelf, coverDepartment, endpaper, pageChapter, pageRight, pageLeft])
    new Image().src = src;
}

/** The big book's place on the shelf, as a transform: spine to the front, at the size and lean it has there. */
function onShelf(spine: HTMLElement, box: HTMLElement, lean: number) {
  const from = spine.getBoundingClientRect();
  const to = box.getBoundingClientRect();
  const scale = spine.offsetHeight / box.offsetHeight;
  const x = from.left + from.width / 2 - to.left - to.width / 2;
  const y = from.top + from.height / 2 - to.top - to.height / 2;
  const at = `translate3d(${x}px,${y}px,${(-box.offsetWidth / 2) * scale}px) scale3d(${scale},${scale},${scale}) rotateZ(${lean}deg) rotateY(90deg)`;
  return { x, y, scale, at };
}

/** A book taken off the home page's shelf: a box with a cover and pages, flown from its place to the middle. */
export function HeldBook(props: HeldBookProps) {
  const { book, spine, touch, back, open, leaving, onOpen, onOpened, onPutBack, onGone, onHold, onLetGo } = props;
  const face = FACES[book.face]!;
  const shell = useRef<HTMLElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const tilt = useRef<HTMLDivElement>(null);
  const solid = useRef<HTMLDivElement>(null);
  const bigSpine = useRef<HTMLSpanElement>(null);
  const titlePage = useRef<HTMLDivElement>(null);
  const skip = useRef<(() => void) | null>(null);
  /** The book that has arrived in the middle. */
  const [landed, setLanded] = useState<CaseBook | null>(null);
  const here = landed === book && !back;
  /** Where a flight was cut short, to go on from there. */
  const cut = useRef<{ book: CaseBook; at: string } | null>(null);

  // On touch it is a real dialog: the page behind is out of reach, focus is on Open, and goes back to the spine after.
  useLayoutEffect(() => {
    if (!touch) return;
    const dialog = shell.current as HTMLDialogElement;
    dialog.showModal();
    return () => dialog.close();
  }, [touch]);

  // Out of the shelf, and back into it.
  useLayoutEffect(() => {
    const flying = solid.current!;
    const middle = box.current!;
    middle.style.setProperty('--ratio', String(spine.offsetWidth / spine.offsetHeight));
    const big = middle.offsetHeight;
    bigSpine.current!.style.setProperty('--ky', String(big / face.height));
    bigSpine.current!.style.setProperty(
      '--kx',
      String(parseFloat(getComputedStyle(middle).getPropertyValue('--thick')) / face.width),
    );
    bigSpine.current!.style.setProperty('--kt', String(big / spine.offsetHeight));

    const shelf = onShelf(spine, middle, book.lean);
    const from = cut.current?.book === book ? cut.current.at : back ? 'none' : shelf.at;
    cut.current = null;
    if (calm()) {
      if (back) onGone();
      else setLanded(book);
      return;
    }
    let frames: Keyframe[];
    if (back) frames = [{ transform: from }, { transform: shelf.at }];
    else {
      const half = (shelf.scale + 1) / 2;
      const aside = clamp((shelf.x / window.innerWidth) * 2);
      frames = [
        { transform: from },
        {
          transform: `translate3d(${shelf.x * 0.4}px,${shelf.y * 0.3 - 54}px,60px) scale3d(${half},${half},${half}) rotateZ(${aside * -3}deg) rotateY(42deg)`,
          offset: 0.46,
        },
        { transform: 'none' },
      ];
      if (from !== shelf.at) frames.splice(1, 1);
    }
    const flight = flying.animate(frames, {
      duration: back ? BACK_MS : from === shelf.at ? OUT_MS : BACK_MS,
      easing: IN_OUT,
      fill: 'forwards',
    });
    flight.onfinish = () => (back ? onGone() : setLanded(book));
    return () => {
      if (flight.playState === 'running') cut.current = { book, at: getComputedStyle(flying).transform };
      flight.onfinish = null;
      flight.cancel();
    };
    // The callbacks only say what happened; a new one is no reason to fly again.
  }, [book, spine, back]);

  // It turns a little towards the mouse: pages on one side, spine on the other.
  useEffect(() => {
    if (calm()) return;
    const turned = tilt.current!;
    const now = { x: 0, y: 0 };
    const aim = { x: 0, y: touch && !open ? -13 : 0 };
    let frame = 0;
    const step = () => {
      now.x += (aim.x - now.x) * 0.16;
      now.y += (aim.y - now.y) * 0.16;
      turned.style.transform = `rotateX(${now.x.toFixed(2)}deg) rotateY(${now.y.toFixed(2)}deg)`;
      frame = Math.abs(aim.x - now.x) + Math.abs(aim.y - now.y) > 0.05 ? requestAnimationFrame(step) : 0;
    };
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(step);
    };
    const follow = (e: PointerEvent) => {
      aim.y = -2 + clamp((e.clientX / window.innerWidth - 0.5) * 2) * 15;
      aim.x = clamp((e.clientY / window.innerHeight - 0.5) * -2) * 5;
      wake();
    };
    wake();
    if (!touch && !open) window.addEventListener('pointermove', follow, { passive: true });
    return () => {
      window.removeEventListener('pointermove', follow);
      cancelAnimationFrame(frame);
    };
  }, [touch, open]);

  // Opening: the cover and the pages turn, then the title page grows over the screen.
  useEffect(() => {
    if (!open || !here) return;
    const middle = box.current!;
    const playing: Animation[] = [];
    const run = (el: Element, frames: Keyframe[], options: KeyframeAnimationOptions) =>
      playing.push(el.animate(frames, { fill: 'both', easing: TURN, ...options }));
    let sheet: HTMLElement | undefined;
    let left = false;

    const aside = Math.max(0, Math.min(middle.offsetWidth * 0.5, (window.innerWidth - middle.offsetWidth) / 2 - 10));
    run(solid.current!, [{ transform: 'none' }, { transform: `translateX(${aside}px)` }], { duration: 620 });
    const [cover, ...leaves] = middle.querySelectorAll('[data-turns]');
    const turns = (degrees: number) => [
      { transform: 'var(--at) rotateY(0deg)' },
      { transform: `var(--at) rotateY(${degrees}deg)` },
    ];
    run(cover!, turns(-177), { duration: LEAF_MS });
    leaves.forEach((leaf, i) => {
      const delay = FIRST_LEAF + i * NEXT_LEAF;
      // Under the page above it until that one lifts.
      if (i)
        run(leaf, [{ visibility: 'hidden' }, { visibility: 'visible' }], {
          duration: delay - NEXT_LEAF,
          easing: 'steps(1, end)',
        });
      run(leaf, turns(-174 + i * 2.4), { delay, duration: LEAF_MS });
      [...leaf.querySelectorAll('[data-strip]')]
        .slice(1)
        .forEach((strip, k) =>
          run(
            strip,
            [
              { transform: 'rotateY(0deg)' },
              { transform: `rotateY(${k ? 20 : 14.7}deg)`, offset: 0.42 },
              { transform: 'rotateY(-4deg)', offset: 0.82 },
              { transform: 'rotateY(0deg)' },
            ],
            { delay, duration: LEAF_MS + 60, easing: 'linear' },
          ),
        );
    });

    const grow = async () => {
      if (left) return;
      const page = titlePage.current!.getBoundingClientRect();
      sheet = document.createElement('div');
      sheet.className = styles.sheet!;
      Object.assign(sheet.style, {
        left: `${page.left}px`,
        top: `${page.top}px`,
        width: `${page.width}px`,
        height: `${page.height}px`,
      });
      // Beside the book, so a dialog's top layer doesn't cover it.
      shell.current!.append(sheet);
      const growing = sheet.animate(
        {
          transform: [
            'none',
            `translate(${-page.left}px,${-page.top}px) scale(${window.innerWidth / page.width},${window.innerHeight / page.height})`,
          ],
        },
        { duration: GROW_MS, easing: IN_OUT, fill: 'forwards' },
      );
      skip.current = () => growing.finish();
      await growing.finished;
      if (!left) onOpened();
    };
    skip.current = () => playing.forEach((a) => a.finish());
    // The last page lies still for a moment before it grows.
    void Promise.all(playing.map((a) => a.finished))
      .then(() => new Promise((resolve) => setTimeout(resolve, 120)))
      .then(grow, () => {});

    return () => {
      left = true;
      skip.current = null;
      playing.forEach((a) => a.cancel());
      if (!sheet) return;
      // The category page is in place behind it: let it through.
      const last = sheet;
      Object.assign(last.style, { inset: '0', width: 'auto', height: 'auto' });
      last.getAnimations().forEach((a) => a.cancel());
      document.body.append(last);
      last.animate({ opacity: [1, 0] }, { duration: 240, easing: 'ease' }).onfinish = () => last.remove();
    };
  }, [open, here]);

  const href = categoryHref(book.path);
  const Shell = touch ? 'dialog' : 'div';
  const about = book.volume ? bookCount(book.count) : `${book.department}, ${bookCount(book.count)}`;
  const scale = coverScale(book.name);
  // Chapter headings: what is inside, spread over the pages that turn.
  const every = book.inside.length > LEAVES / 2 ? 1 : 2;

  return createPortal(
    <Shell
      ref={shell as React.Ref<HTMLDialogElement & HTMLDivElement>}
      className={styles.shell}
      data-touch={touch || undefined}
      data-here={here || undefined}
      data-back={back || undefined}
      data-open={open || undefined}
      onClick={open ? () => skip.current?.() : undefined}
      {...(touch
        ? {
            'aria-label': `${book.name}, ${about}`,
            onCancel: (e: React.SyntheticEvent) => {
              e.preventDefault();
              onPutBack();
            },
            // Closed by the browser itself (a phone's back gesture).
            onClose: onPutBack,
          }
        : { 'aria-hidden': true })}
    >
      <div className={styles.dim} onClick={open ? undefined : onPutBack} />
      <div ref={box} className={styles.box} aria-hidden>
        <div className={styles.shade} />
        <div ref={tilt} className={styles.solid}>
          <div ref={solid} className={styles.solid}>
            <div className={cn(styles.face, styles.spine)}>
              <Spine ref={bigSpine} book={book} />
            </div>
            <div className={cn(styles.face, styles.rear)} />
            <div className={cn(styles.face, styles.fore)} />
            <div className={cn(styles.face, styles.top)} />
            <div className={cn(styles.face, styles.bottom)} />
            <div ref={titlePage} className={cn(styles.face, styles.titlePage)}>
              <DepartmentIcon path={book.path} className={styles.icon} />
              <p className={styles.about}>{about}</p>
              <p className={styles.title} style={{ '--scale': scale } as CSSProperties}>
                {book.name}
              </p>
              <Emblem book={book} />
              <Inside names={book.inside.slice(0, 3)} />
              <p className={styles.imprint}>Readers Planet</p>
            </div>
            {/* What turns, in the order it turns: the cover, then the pages. */}
            <div data-turns className={styles.turns} style={{ '--z': '6px' } as CSSProperties}>
              <div className={cn(styles.face, styles.cover)} data-volume={book.volume || undefined}>
                <DepartmentIcon path={book.path} className={styles.icon} />
                <p className={styles.about}>{about}</p>
                <p className={styles.title} style={{ '--scale': scale } as CSSProperties}>
                  {book.name}
                </p>
                <Inside names={book.inside.slice(0, 3)} />
                <Emblem book={book} />
              </div>
              <div className={cn(styles.face, styles.endpaper)} />
            </div>
            {Array.from({ length: LEAVES }, (_, i) => {
              const heading = i % every ? undefined : book.inside[i / every];
              return (
                <div
                  key={i}
                  data-turns
                  className={cn(styles.turns, styles.leaf)}
                  style={{ '--z': `${(LEAVES - i) * 0.7}px` } as CSSProperties}
                >
                  <Strips
                    right={
                      <>
                        {heading && (
                          <span className={styles.heading}>
                            {heading}
                            <Emblem book={book} />
                          </span>
                        )}
                        <span className={styles.number}>{5 + i * 2}</span>
                      </>
                    }
                    left={<span className={styles.number}>{6 + i * 2}</span>}
                    chapter={!!heading}
                  />
                </div>
              );
            })}
          </div>
        </div>
        <div
          className={styles.hit}
          onPointerEnter={onHold}
          onPointerLeave={touch ? undefined : onLetGo}
          onClick={onOpen}
        />
      </div>
      {touch ? (
        <div className={styles.actions}>
          <Link
            href={href}
            onClick={(e) => {
              e.preventDefault();
              onOpen();
            }}
            className="inline-flex min-h-12 min-w-0 items-center rounded-full bg-brand px-6 py-2 font-bold text-surface hover:bg-brand-strong active:scale-[.97]"
          >
            Open {book.name}
          </Link>
          <button
            type="button"
            onClick={onPutBack}
            className="grid size-12 flex-none place-items-center rounded-full border border-line-strong bg-surface hover:bg-brand-soft active:scale-[.97]"
          >
            <XIcon aria-hidden className="size-5" strokeWidth={2.2} />
            <span className="sr-only">Put it back</span>
          </button>
        </div>
      ) : (
        <p className={styles.tip}>Click the book to open it</p>
      )}
      {leaving && <p className={styles.waiting}>Opening {book.name}…</p>}
      {/* The category loads while the pages turn, so it is there when they have. */}
      {open && <Link href={href} prefetch tabIndex={-1} aria-hidden className={styles.ahead} />}
    </Shell>,
    document.body,
  );
}

const Emblem = ({ book }: { book: CaseBook }) => (
  <span className={styles.emblem} style={{ '--emblem': EMBLEMS.indexOf(book.emblem) } as CSSProperties} />
);

const Inside = ({ names }: { names: string[] }) =>
  names.length > 0 && (
    <ul className={styles.inside}>
      {names.map((name) => (
        <li key={name}>{name}</li>
      ))}
    </ul>
  );

/** One leaf of paper: strips hinged to each other, each showing its slice of the right-hand and the left-hand page. */
function Strips({
  right,
  left,
  chapter,
  strip = 0,
}: {
  right: ReactNode;
  left: ReactNode;
  chapter: boolean;
  strip?: number;
}) {
  return (
    <div data-strip className={styles.strip}>
      <div className={styles.slice}>
        <div className={cn(styles.page, chapter && styles.chapter)} style={{ '--slice': strip } as CSSProperties}>
          {right}
        </div>
      </div>
      <div className={cn(styles.slice, styles.reverse)}>
        <div className={cn(styles.page, styles.left)} style={{ '--slice': STRIPS - 1 - strip } as CSSProperties}>
          {left}
        </div>
      </div>
      {strip < STRIPS - 1 && <Strips right={right} left={left} chapter={chapter} strip={strip + 1} />}
    </div>
  );
}
