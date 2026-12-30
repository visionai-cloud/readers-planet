'use client';

import { formatPKR } from '@rp/shared';
import type { SearchSuggestions } from '@rp/shared/catalog';
import { ChevronLeftIcon, SearchIcon } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { isSearchText } from '@rp/shared';
import { searchHref } from '@/lib/routes';
import { editionLabel } from '@/lib/edition';
import { STOCK_DOT, stockStatus } from '@/lib/stock';
import { canSuggest, highlight, suggestOptions, suggestUrl, type SuggestOption } from '@/lib/suggest';
import { cn } from '@/lib/utils';
import { BookCover } from './book-cover';

const OPTION =
  'flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 aria-selected:bg-accent aria-selected:outline-3 aria-selected:-outline-offset-3 aria-selected:outline-focus';
const HELP = 'Search by title, author, ISBN or publisher. Urdu titles can be typed in Urdu script too.';
/** Phones and small tablets: the search opens as a full screen (design: m-search.html). */
const FULL_SCREEN = '(max-width: 1023.98px)';

/**
 * The site search with suggestions while typing: books, authors, and the full search. An ARIA combobox: arrow keys
 * move through the suggestions, Enter opens one (or searches), Escape closes them. Without JavaScript it is a plain
 * GET form to /search. The field and the red button are one control, so the group carries the focus ring and
 * no part of it is drawn on the button (MASTER.md). On phones it opens as a full screen with a Back arrow while in use
 * (design: m-search.html): the same field, so nothing typed is lost. `large`: the home page's hero.
 */
export function SearchBox({ className, large = false }: { className?: string; large?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const current = pathname === '/search' ? (params.get('q') ?? '') : '';
  const [query, setQuery] = useState(current);
  // Suggestions belong to the query they were fetched for; once the field changes they are stale and can't be chosen.
  const [suggested, setSuggested] = useState<{ query: string; options: SuggestOption[] }>({ query: '', options: [] });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  // Phones: the search fills the screen from the moment the field is tapped until Back, Escape or a choice.
  const [fullScreen, setFullScreen] = useState(false);
  const typed = useRef(false);
  const pending = useRef<{ request: AbortController; timer: ReturnType<typeof setTimeout> } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const listId = useId();

  // On a slow phone the shopper may type before the page's JavaScript is ready: pick up what is already in the field,
  // so it isn't lost and gets suggestions.
  useEffect(() => {
    const early = input.current?.value ?? '';
    if (early && early !== current) {
      typed.current = true;
      setQuery(early);
    }
    // Once, on mount: `current` is what the server rendered.
  }, []);

  // Show the search being viewed after a navigation (not on mount: the field already shows it, and an early entry
  // picked up above must not be wiped).
  const shownCurrent = useRef(current);
  useEffect(() => {
    if (shownCurrent.current === current) return;
    shownCurrent.current = current;
    typed.current = false;
    setQuery(current);
    setOpen(false);
  }, [current]);

  // A new page closes the full-screen search; while it is open, the page behind doesn't scroll.
  useEffect(() => setFullScreen(false), [pathname]);
  useEffect(() => {
    if (!fullScreen) return;
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => {
      root.style.overflow = before;
    };
  }, [fullScreen]);

  // Suggestions for what the shopper typed: 150 ms after they pause, cancelling older requests. They are optional, so
  // a failure just means none.
  useEffect(() => {
    if (!typed.current) return;
    if (!canSuggest(query)) {
      setOpen(false);
      return;
    }
    const request = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(suggestUrl(query), { signal: request.signal, headers: { accept: 'application/json' } });
        if (!res.ok) return;
        const data = (await res.json()) as SearchSuggestions;
        // The shopper may have searched or picked something meanwhile: a late answer must not reopen the list.
        if (request.signal.aborted || !typed.current) return;
        setSuggested({ query: query.trim(), options: suggestOptions(query, data) });
        setActive(-1);
        setOpen(true);
      } catch {
        // Cancelled, or offline: no suggestions.
      }
    }, 150);
    pending.current = { request, timer };
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [query]);

  const options = suggested.query === query.trim() ? suggested.options : [];
  const shown = open && options.length > 0;

  const go = (href: string) => {
    typed.current = false;
    if (pending.current) {
      clearTimeout(pending.current.timer);
      pending.current.request.abort();
    }
    setOpen(false);
    setFullScreen(false);
    router.push(href);
  };

  const closeFullScreen = () => {
    setFullScreen(false);
    setOpen(false);
    input.current?.blur();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const n = options.length;
    if (e.key === 'ArrowDown' && n > 0) {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % n);
    } else if (e.key === 'ArrowUp' && n > 0) {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i <= 0 ? n - 1 : i - 1));
    } else if (e.key === 'Enter' && shown && active >= 0) {
      e.preventDefault();
      go(options[active]!.href);
    } else if (e.key === 'Escape' && (shown || fullScreen)) {
      e.preventDefault();
      setOpen(false);
      setActive(-1);
      if (fullScreen) closeFullScreen();
    }
  };

  const books = options.filter((o) => o.kind === 'book');
  const authors = options.filter((o) => o.kind === 'author');
  const all = options.find((o) => o.kind === 'all');
  const option = (o: SuggestOption, children: ReactNode) => (
    <li
      key={o.id}
      id={o.id}
      role="option"
      aria-selected={options[active]?.id === o.id}
      onMouseEnter={() => setActive(options.indexOf(o))}
      onClick={() => go(o.href)}
      className={OPTION}
    >
      {children}
    </li>
  );

  return (
    <form
      role="search"
      action="/search"
      className={cn(
        'relative flex',
        className,
        fullScreen &&
          'fixed inset-0 z-50 flex-col gap-3 overflow-y-auto overscroll-contain bg-paper p-3 pt-[max(12px,env(safe-area-inset-top))]',
      )}
      onSubmit={(e) => {
        e.preventDefault();
        // The browser's minLength counts spaces; the search rule doesn't. Say so here instead of on an empty page.
        if (!isSearchText(query)) {
          input.current?.setCustomValidity('Type at least 2 letters to search.');
          input.current?.reportValidity();
          return;
        }
        go(searchHref(query.trim()));
      }}
    >
      <label htmlFor={inputId} className="sr-only">
        Search books
      </label>
      <div className={cn('flex min-w-0 items-center gap-1', fullScreen ? 'flex-none' : 'flex-1')}>
        {fullScreen && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={closeFullScreen}
            className="-ml-1 inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-soft"
          >
            <ChevronLeftIcon aria-hidden className="size-6" />
            <span className="sr-only">Close search</span>
          </button>
        )}
        <div
          className={cn(
            'flex min-w-0 flex-1 items-center rounded-full border-[1.5px] border-input bg-surface p-[3px] pl-4 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-focus [&_:focus-visible]:outline-none',
            large && !fullScreen && 'shadow-[0_18px_40px_-26px_var(--color-ink)] lg:p-1.5 lg:pl-6',
          )}
        >
          <SearchIcon aria-hidden className="size-5 shrink-0 text-ink-3" strokeWidth={2} />
          <input
            ref={input}
            id={inputId}
            name="q"
            type="search"
            required
            minLength={2}
            maxLength={100}
            value={query}
            onChange={(e) => {
              typed.current = true;
              e.target.setCustomValidity('');
              setActive(-1);
              setQuery(e.target.value);
            }}
            onKeyDown={onKeyDown}
            // On a full screen the suggestions stay when the keyboard closes; the dropdown closes when the field is left.
            onBlur={() => !fullScreen && setOpen(false)}
            onFocus={() => {
              if (window.matchMedia(FULL_SCREEN).matches) setFullScreen(true);
              if (options.length > 0 && typed.current && canSuggest(query)) setOpen(true);
            }}
            role="combobox"
            aria-expanded={shown}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={shown && active >= 0 ? options[active]?.id : undefined}
            placeholder="Title, author, ISBN or publisher"
            autoComplete="off"
            enterKeyHint="search"
            className={cn(
              'h-11 min-w-0 flex-1 bg-transparent px-2.5 text-base placeholder:text-ink-3',
              large && !fullScreen && 'lg:h-[52px] lg:px-3 lg:text-[17px]',
            )}
          />
          <button
            type="submit"
            className={cn(
              'inline-flex h-11 shrink-0 items-center justify-center rounded-full bg-primary px-5 text-[15px] font-bold text-primary-foreground transition-[transform,background-color] duration-160 ease-spring hover:bg-primary-hover active:scale-[.97]',
              large && !fullScreen && 'lg:h-[52px] lg:px-7 lg:text-base',
            )}
          >
            Search
          </button>
        </div>
      </div>

      <p role="status" className="sr-only">
        {shown ? `${books.length + authors.length} suggestions` : ''}
      </p>
      <ul
        id={listId}
        role="listbox"
        aria-label="Suggestions"
        hidden={!shown}
        // Keep focus in the field while choosing with the mouse.
        onMouseDown={(e) => e.preventDefault()}
        className={cn(
          'py-1.5',
          fullScreen
            ? 'static'
            : 'absolute inset-x-0 top-full z-30 mt-1.5 max-h-[70dvh] overflow-y-auto overscroll-contain rounded-xl border border-line bg-surface shadow-lg',
        )}
      >
        {books.length > 0 && (
          <li role="presentation">
            <p aria-hidden className="px-3 pt-1 pb-1 text-[13px] font-bold text-ink-3">
              Books
            </p>
            <ul role="group" aria-label="Books">
              {books.map(
                (o) =>
                  o.kind === 'book' &&
                  option(
                    o,
                    <>
                      <span className="w-10 shrink-0">
                        <BookCover
                          slug={o.work.slug}
                          title={o.work.title}
                          titleUr={null}
                          coverPath={o.work.edition.coverPath}
                          sizes="40px"
                          bare
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex min-w-0 items-baseline gap-2">
                          <span className="truncate text-[15px] font-medium">
                            {highlight(o.work.title, query).map((piece, i) =>
                              piece.match ? (
                                <strong key={i} className="font-extrabold">
                                  {piece.text}
                                </strong>
                              ) : (
                                piece.text
                              ),
                            )}
                          </span>
                          {o.work.titleUr && (
                            <span lang="ur" dir="rtl" className="shrink-0 font-urdu text-sm leading-[1.6]">
                              {o.work.titleUr}
                            </span>
                          )}
                        </span>
                        <span className="block truncate text-[13px] text-ink-3">
                          {[
                            o.work.authors.map((a) => a.name).join(', '),
                            editionLabel(o.work.edition.format, o.work.edition.languageCode),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-0.5">
                        <span className="text-sm font-bold tabular-nums">
                          {formatPKR(o.work.edition.price.pricePaisa)}
                        </span>
                        <span className="flex items-center gap-1.5 text-xs text-ink-2">
                          <span
                            aria-hidden
                            className={cn(
                              'size-1.5 rounded-full',
                              STOCK_DOT[stockStatus(o.work.edition.availability).tone],
                            )}
                          />
                          {stockStatus(o.work.edition.availability).label}
                        </span>
                      </span>
                    </>,
                  ),
              )}
            </ul>
          </li>
        )}
        {authors.length > 0 && (
          <li role="presentation">
            <p aria-hidden className="px-3 pt-2 pb-1 text-[13px] font-bold text-ink-3">
              Authors
            </p>
            <ul role="group" aria-label="Authors">
              {authors.map(
                (o) =>
                  o.kind === 'author' &&
                  option(
                    o,
                    <>
                      <span
                        aria-hidden
                        className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-soft text-xs font-bold"
                      >
                        {o.author.name
                          .split(/\s+/)
                          .map((w) => w[0])
                          .slice(0, 2)
                          .join('')}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{o.author.name}</span>
                      <span className="shrink-0 text-[13px] text-ink-3">
                        {o.author.workCount} {o.author.workCount === 1 ? 'book' : 'books'}
                      </span>
                    </>,
                  ),
              )}
            </ul>
          </li>
        )}
        {all && (
          <li
            id={all.id}
            role="option"
            aria-selected={options[active]?.id === all.id}
            onMouseEnter={() => setActive(options.indexOf(all))}
            onClick={() => go(all.href)}
            className="mx-3 mt-2 flex min-h-12 cursor-pointer items-center justify-center rounded-[10px] border-[1.5px] border-ink px-3 text-center font-semibold hover:bg-soft aria-selected:bg-soft aria-selected:outline-3 aria-selected:outline-offset-2 aria-selected:outline-focus"
          >
            See all results for “{all.kind === 'all' ? all.query : ''}”
          </li>
        )}
        <li role="presentation" aria-hidden className="px-3 pt-3 pb-1.5 text-[13px] text-ink-3">
          {HELP}
        </li>
      </ul>
      {fullScreen && !shown && <p className="px-1 text-sm text-ink-3">{HELP}</p>}
    </form>
  );
}
