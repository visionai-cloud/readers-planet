'use client';

import { PauseIcon, PlayIcon, RotateCcwIcon } from 'lucide-react';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import library from '@/assets/art/library.webp';
import { filmSources, mayPlay } from '@/lib/hero-film';
import { cn } from '@/lib/utils';

type Connection = { saveData?: boolean; effectiveType?: string };

const FILM = 'absolute inset-0 size-full transition-opacity duration-300';
const CONTROL =
  'inline-flex h-11 items-center justify-center gap-2 rounded-full border border-line-strong/60 bg-surface text-sm font-semibold hover:bg-brand-soft active:scale-[.97]';

/**
 * The home page's drawing: someone reading by the window of a library. The still picture is part of the page (its
 * largest paint); once the page has loaded and gone quiet, a small silent film of the same drawing fades in over it:
 * she turns her pages, clouds pass. It pauses off screen and with its own button, and "Draw it again" plays the
 * drawing being drawn. Still for people who turn motion off, on data savers and on slow connections (lib/hero-film.ts).
 */
export function LibraryScene({ className }: { className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const reading = useRef<HTMLVideoElement>(null);
  const drawing = useRef<HTMLVideoElement>(null);
  const [films, setFilms] = useState<ReturnType<typeof filmSources> | null>(null);
  const [moving, setMoving] = useState(false);
  const [paused, setPaused] = useState(false);
  // The drawing being drawn: asked for, then showing.
  const [redraw, setRedraw] = useState<'no' | 'loading' | 'playing'>('no');

  useEffect(() => {
    const { connection } = navigator as Navigator & { connection?: Connection };
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!mayPlay({ reducedMotion, saveData: connection?.saveData, effectiveType: connection?.effectiveType })) return;
    let idle: number | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const choose = () => box.current && setFilms(filmSources(box.current.clientWidth, window.devicePixelRatio));
    // After everything the page needs: covers, fonts, scripts.
    const whenQuiet = () => {
      if ('requestIdleCallback' in window) idle = window.requestIdleCallback(choose, { timeout: 4000 });
      else timer = setTimeout(choose, 1200);
    };
    if (document.readyState === 'complete') whenQuiet();
    else window.addEventListener('load', whenQuiet, { once: true });
    return () => {
      window.removeEventListener('load', whenQuiet);
      if (idle !== undefined) window.cancelIdleCallback(idle);
      clearTimeout(timer);
    };
  }, []);

  // Plays only while it can be seen, and not under the film of the drawing being drawn.
  const wanted = !!films && !paused && redraw !== 'playing';
  useEffect(() => {
    const film = reading.current;
    if (!film || !wanted) return;
    const watch = new IntersectionObserver(([entry]) => {
      // A browser may refuse to play by itself (low battery): the still picture stays.
      if (entry!.isIntersecting) film.play().catch(() => {});
      else film.pause();
    });
    watch.observe(film);
    return () => {
      watch.disconnect();
      film.pause();
    };
  }, [wanted]);

  const drawAgain = () => {
    if (redraw !== 'no') return;
    setPaused(false);
    setRedraw('loading');
    const film = drawing.current!;
    film.currentTime = 0;
    film.play().catch(() => setRedraw('no'));
  };

  return (
    <div ref={box} className={cn('relative aspect-square', className)}>
      <Image
        src={library}
        alt="Drawing: a young woman in an armchair reads a red book by the window of a library, a lamp beside her and shelves all around."
        fill
        sizes="(min-width: 1280px) 620px, (min-width: 1024px) 50vw, 100vw"
        loading="eager"
        fetchPriority="high"
      />
      {films && (
        <>
          <video
            ref={reading}
            src={films.reading}
            muted
            loop
            playsInline
            disablePictureInPicture
            preload="auto"
            aria-hidden
            tabIndex={-1}
            onPlaying={() => setMoving(true)}
            className={cn(FILM, moving ? 'opacity-100' : 'opacity-0')}
          />
          <video
            ref={drawing}
            src={films.drawing}
            muted
            playsInline
            disablePictureInPicture
            preload="none"
            aria-hidden
            tabIndex={-1}
            onPlaying={() => setRedraw('playing')}
            onEnded={() => {
              // Straight on from the finished drawing, which is where the loop starts.
              if (reading.current) reading.current.currentTime = 0;
              setRedraw('no');
            }}
            className={cn(FILM, 'duration-0', redraw === 'playing' ? 'opacity-100' : 'pointer-events-none opacity-0')}
          />
          {moving && (
            <div className="absolute right-[4%] bottom-0 flex gap-2 lg:-bottom-3">
              <button type="button" onClick={() => setPaused(!paused)} className={cn(CONTROL, 'w-11')}>
                {paused ? (
                  <PlayIcon aria-hidden className="size-4" strokeWidth={2.2} />
                ) : (
                  <PauseIcon aria-hidden className="size-4" strokeWidth={2.2} />
                )}
                <span className="sr-only">{paused ? 'Play the drawing' : 'Pause the drawing'}</span>
              </button>
              <button
                type="button"
                onClick={drawAgain}
                // While it plays a press does nothing; it stays focusable (a disabled button drops focus).
                aria-disabled={redraw !== 'no' || undefined}
                className={cn(CONTROL, 'px-4', redraw !== 'no' && 'pointer-events-none')}
              >
                <RotateCcwIcon aria-hidden className="size-4" strokeWidth={2.2} />
                Draw it again
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
