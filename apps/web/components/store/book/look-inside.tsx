'use client';

import { BookOpenIcon, ChevronLeftIcon, ChevronRightIcon, PlayIcon } from 'lucide-react';
import Image from 'next/image';
import { useCallback, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { buttonVariants } from '@/components/ui/button';
import { pageName, samplePagesLabel, type LookInside as LookInsideData } from '@/lib/look-inside';
import { cn } from '@/lib/utils';

/** Tiles on desktop's one row: the video (wider) and four pages, or five pages without a video. */
const DESK_PAGES = { video: 4, none: 5 };

/**
 * Look inside (design: Product.dc.html): the flip-through video and the sample pages. Phones swipe a row of pages;
 * desktop shows one row, its last tile opening the rest. A page opens the viewer, a row that snaps one page at a time
 * (native scrolling: momentum and soft edges come with it). YouTube is loaded only when the video is played.
 */
export function LookInside({ title, look }: { title: string; look: LookInsideData }) {
  const { pages, video } = look;
  const [viewing, setViewing] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const videoHead = useRef<HTMLDivElement>(null);
  const shown = video ? DESK_PAGES.video : DESK_PAGES.none;
  const more = pages.length - shown;

  return (
    <section
      id="look-inside"
      aria-labelledby="look-inside-title"
      className="flex scroll-mt-16 flex-col gap-3 pt-7 lg:gap-4 lg:pt-0"
    >
      <h2 id="look-inside-title" className="font-serif text-xl font-semibold lg:text-[28px]">
        Look inside
      </h2>
      <ul
        className={cn(
          'relative -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-2.5 overflow-x-auto overscroll-x-contain px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:grid lg:gap-3.5 lg:overflow-visible lg:px-0 lg:pb-0',
          video ? 'lg:grid-cols-[1.4fr_repeat(4,minmax(0,1fr))]' : 'lg:grid-cols-5',
        )}
      >
        {video && (
          <li className="w-[150px] shrink-0 snap-start lg:w-auto">
            <button
              type="button"
              onClick={() => setPlaying(true)}
              className="relative flex size-full min-h-[196px] items-center justify-center overflow-hidden rounded-xl bg-ink text-paper transition-transform duration-160 ease-spring active:scale-[.98] motion-reduce:active:scale-100 lg:min-h-[250px]"
            >
              {/* Two pages of an open book behind the play button (design: Product.dc.html). */}
              <span
                aria-hidden
                className="absolute top-[20%] left-[18%] h-[58%] w-[34%] -rotate-6 rounded-[2px_4px_4px_2px] bg-marigold"
              />
              <span
                aria-hidden
                className="absolute top-[22%] left-[44%] h-[56%] w-[34%] rotate-[4deg] rounded-[2px] bg-paper"
              />
              <span className="relative inline-flex size-14 items-center justify-center rounded-full bg-surface text-ink shadow-md lg:size-16">
                <PlayIcon aria-hidden className="size-6 translate-x-px fill-current" />
              </span>
              <span className="absolute bottom-3 left-3.5 text-[13px] font-semibold">
                Flip-through video<span className="sr-only">: play it</span>
              </span>
            </button>
          </li>
        )}
        {pages.map((page, i) => (
          <li key={page.id} className={cn('w-[132px] shrink-0 snap-start lg:w-auto', i >= shown && 'lg:hidden')}>
            <button
              type="button"
              onClick={() => setViewing(i)}
              className="group relative flex size-full flex-col gap-2 rounded-xl border border-line bg-surface p-2.5 text-left transition-transform duration-160 ease-spring active:scale-[.98] motion-reduce:active:scale-100 lg:p-3"
            >
              <span className="relative block aspect-[3/4] w-full overflow-hidden rounded-[2px] border border-line bg-paper">
                <Image src={page.src} alt="" fill sizes="(min-width: 1024px) 200px, 132px" className="object-contain" />
                {i === shown - 1 && more > 0 && (
                  <span className="absolute inset-0 hidden flex-col items-center justify-center gap-0.5 bg-ink/70 text-paper lg:flex">
                    <span className="text-2xl font-bold">+{more}</span>
                    <span className="text-[13px] font-semibold">more pages</span>
                  </span>
                )}
              </span>
              <span className="line-clamp-2 min-h-[1lh] text-[13px] font-semibold text-ink-2 group-hover:text-ink">
                {page.caption}
                <span className="sr-only">
                  {page.caption ? ', ' : ''}open page {i + 1} of {pages.length}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {pages.length > 0 && (
        <p className="text-sm text-ink-3">
          {samplePagesLabel(pages.length)} from the book{video ? ', and a video of it' : ''}.
        </p>
      )}

      {viewing !== null && <PageViewer title={title} look={look} start={viewing} onClose={() => setViewing(null)} />}
      {video && (
        <Dialog open={playing} onOpenChange={setPlaying}>
          <DialogContent
            className={cn(
              // Light text on the title only: the close button keeps its own dark-on-light colours.
              'bg-ink',
              video.tall ? 'w-[min(calc(100vw-32px),420px)]' : 'w-[min(calc(100vw-32px),960px)]',
            )}
            // Focus starts on the heading, not in the player: keys pressed inside YouTube's frame never reach this
            // page, so Escape would no longer close the dialog.
            initialFocus={videoHead}
          >
            <div ref={videoHead} tabIndex={-1} className="flex min-h-[72px] items-center px-5 pr-16 outline-none">
              <DialogTitle className="text-lg font-semibold text-paper">Flip-through video</DialogTitle>
            </div>
            <div
              className={cn('w-full bg-ink', video.tall ? 'aspect-[9/16] max-h-[calc(100dvh-140px)]' : 'aspect-video')}
            >
              {/* Mounted only while open: closing stops it, and nothing loads from YouTube before Play. */}
              {playing && (
                <iframe
                  src={video.embedUrl}
                  title={`Flip-through video of ${title}`}
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                  // YouTube's player needs to know which site it is on.
                  referrerPolicy="strict-origin-when-cross-origin"
                  className="size-full"
                />
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </section>
  );
}

/** The pages one at a time: swipe, the arrow buttons or the arrow keys; the page's caption and place above it. */
function PageViewer({
  title,
  look,
  start,
  onClose,
}: {
  title: string;
  look: LookInsideData;
  start: number;
  onClose: () => void;
}) {
  const { pages } = look;
  const track = useRef<HTMLUListElement | null>(null);
  const [at, setAt] = useState(start);
  const page = pages[at]!;
  // Open on the page chosen, without scrolling through the ones before it. A callback ref: the dialog mounts its
  // content after this component's effects have run.
  const attach = useCallback(
    (el: HTMLUListElement | null) => {
      track.current = el;
      if (el) el.scrollLeft = start * el.clientWidth;
    },
    [start],
  );

  const go = (i: number) => {
    const el = track.current;
    if (!el || i < 0 || i >= pages.length) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ left: i * el.clientWidth, behavior: still ? 'auto' : 'smooth' });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="flex h-[calc(100dvh-32px)] flex-col overflow-hidden lg:h-[min(calc(100dvh-48px),980px)] lg:w-[min(calc(100vw-48px),880px)]"
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') go(at + 1);
          else if (e.key === 'ArrowLeft') go(at - 1);
        }}
      >
        <div className="flex min-h-[72px] flex-col justify-center gap-0.5 border-b border-line px-5 py-3 pr-16">
          <DialogTitle className="text-lg leading-tight font-semibold">Look inside {title}</DialogTitle>
          <p aria-live="polite" className="text-sm text-ink-2">
            {pageName(page, at, pages.length)}
          </p>
        </div>
        <ul
          ref={attach}
          tabIndex={-1}
          onScroll={(e) => {
            const el = e.currentTarget;
            const i = Math.round(el.scrollLeft / el.clientWidth);
            if (i !== at && i >= 0 && i < pages.length) setAt(i);
          }}
          className="flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overscroll-x-contain bg-soft [scrollbar-width:none]"
        >
          {pages.map((p, i) => (
            <li key={p.id} className="relative h-full w-full shrink-0 snap-center snap-always">
              <Image
                src={p.src}
                alt={pageName(p, i, pages.length)}
                fill
                sizes="(min-width: 1024px) 880px, 100vw"
                className="object-contain p-3"
                // The page opened and its neighbours at once; the rest as they come near.
                loading={Math.abs(i - start) <= 1 ? 'eager' : 'lazy'}
              />
            </li>
          ))}
        </ul>
        {pages.length > 1 && (
          <div className="flex items-center justify-between gap-3 border-t border-line px-3 py-2.5">
            <button
              type="button"
              onClick={() => go(at - 1)}
              disabled={at === 0}
              className={cn(buttonVariants({ variant: 'outline' }), 'disabled:opacity-40')}
            >
              <ChevronLeftIcon aria-hidden data-icon="inline-start" />
              Previous<span className="sr-only"> page</span>
            </button>
            <span aria-hidden className="text-sm font-semibold text-ink-2 tabular-nums">
              {at + 1} / {pages.length}
            </span>
            <button
              type="button"
              onClick={() => go(at + 1)}
              disabled={at === pages.length - 1}
              className={cn(buttonVariants({ variant: 'outline' }), 'disabled:opacity-40')}
            >
              Next<span className="sr-only"> page</span>
              <ChevronRightIcon aria-hidden data-icon="inline-end" />
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Phones: the way in over the foot of the cover (design: m-product.html), so the first screen keeps its height. The
 * tap area is the cover's full width.
 */
export function LookInsideCoverLink({ look }: { look: LookInsideData }) {
  return (
    <a href="#look-inside" className="absolute inset-x-0 bottom-0 flex h-11 items-end justify-center pb-1.5 lg:hidden">
      <span className="inline-flex items-center gap-1 rounded-full bg-ink/85 px-2.5 py-1 text-[11px] font-semibold text-paper">
        {look.pages.length ? (
          <>
            <BookOpenIcon aria-hidden className="size-3.5" />
            Look inside<span className="sr-only">: {samplePagesLabel(look.pages.length)}</span>
          </>
        ) : (
          <>
            <PlayIcon aria-hidden className="size-3 fill-current" />
            Video<span className="sr-only">: the flip-through video</span>
          </>
        )}
      </span>
    </a>
  );
}

/** Desktop: the way in under the cover (design: Product.dc.html's thumbnails), to the pages and to the video. */
export function LookInsideLinks({ look }: { look: LookInsideData }) {
  const tile =
    'flex h-[92px] w-[70px] flex-col items-center justify-center gap-1 rounded-lg border p-1.5 text-center text-[11px] font-semibold';
  return (
    <div className="hidden justify-center gap-3 pt-5 lg:flex">
      {look.pages.length > 0 && (
        <a href="#look-inside" className={cn(tile, 'border-line bg-surface hover:border-ink')}>
          <BookOpenIcon aria-hidden className="size-[22px]" strokeWidth={1.8} />
          Look inside<span className="sr-only">: {samplePagesLabel(look.pages.length)}</span>
        </a>
      )}
      {look.video && (
        <a href="#look-inside" className={cn(tile, 'border-ink bg-ink text-paper hover:bg-ink-2')}>
          <PlayIcon aria-hidden className="size-[22px] fill-current" />
          Video<span className="sr-only">: the flip-through video</span>
        </a>
      )}
    </div>
  );
}
