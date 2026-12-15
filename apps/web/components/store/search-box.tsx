'use client';

import { formatPKR } from '@rp/shared';
import type { SearchSuggestions } from '@rp/shared/catalog';
import { SearchIcon } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { isSearchText } from '@rp/shared';
import { searchHref } from '@/lib/routes';
import { canSuggest, suggestOptions, suggestUrl, type SuggestOption } from '@/lib/suggest';
import { cn } from '@/lib/utils';
import { BookCover } from './book-cover';

const OPTION =
  'flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2 aria-selected:bg-accent aria-selected:outline-3 aria-selected:-outline-offset-3 aria-selected:outline-focus';

/**
 * The site search with suggestions while typing: books, authors, and the full search. An ARIA combobox: arrow keys
 * move through the suggestions, Enter opens one (or searches), Escape closes them. Without JavaScript it is a plain
 * GET form to /search. The field and the marigold button are one control, so the group carries the focus ring and
 * no part of it is drawn on marigold (MASTER.md).
 */
export function SearchBox({ className }: { className?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const current = pathname === '/search' ? (params.get('q') ?? '') : '';
  const [query, setQuery] = useState(current);
  // Suggestions belong to the query they were fetched for; once the field changes they are stale and can't be chosen.
  const [suggested, setSuggested] = useState<{ query: string; options: SuggestOption[] }>({ query: '', options: [] });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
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
    router.push(href);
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
    } else if (e.key === 'Escape' && shown) {
      e.preventDefault();
      setOpen(false);
      setActive(-1);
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
      className={cn('relative flex', className)}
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
      <div className="flex min-w-0 flex-1 rounded-lg focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-focus [&_:focus-visible]:outline-none">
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
          onBlur={() => setOpen(false)}
          onFocus={() => options.length > 0 && typed.current && canSuggest(query) && setOpen(true)}
          role="combobox"
          aria-expanded={shown}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={shown && active >= 0 ? options[active]?.id : undefined}
          placeholder="Title, author, ISBN or publisher…"
          autoComplete="off"
          enterKeyHint="search"
          className="h-12 min-w-0 flex-1 rounded-l-lg border-[1.5px] border-r-0 border-input bg-surface px-3.5 text-base placeholder:text-ink-3 lg:h-[50px] lg:px-4"
        />
        <button
          type="submit"
          className="inline-flex h-12 w-[54px] shrink-0 items-center justify-center gap-2 rounded-r-lg bg-primary font-semibold text-primary-foreground hover:brightness-95 lg:h-[50px] lg:w-auto lg:px-[22px]"
        >
          <SearchIcon aria-hidden className="size-[22px] lg:size-5" strokeWidth={2.2} />
          <span className="sr-only lg:not-sr-only">Search</span>
        </button>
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
        className="absolute inset-x-0 top-full z-30 mt-1.5 max-h-[70dvh] overflow-y-auto overscroll-contain rounded-xl border border-line bg-surface py-1.5 shadow-lg"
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
                      <span className="w-8 shrink-0">
                        <BookCover
                          slug={o.work.slug}
                          title={o.work.title}
                          titleUr={null}
                          coverPath={o.work.edition.coverPath}
                          sizes="32px"
                          bare
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-serif font-semibold">{o.work.title}</span>
                        <span className="block truncate text-[13px] text-ink-3">
                          {o.work.authors.map((a) => a.name).join(', ')}
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-bold tabular-nums">
                        {formatPKR(o.work.edition.price.pricePaisa)}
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
        {all &&
          option(
            all,
            <>
              <SearchIcon aria-hidden className="size-5 shrink-0 text-ink-3" />
              <span className="font-semibold">See all results for “{all.kind === 'all' ? all.query : ''}”</span>
            </>,
          )}
      </ul>
    </form>
  );
}
