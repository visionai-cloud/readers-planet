import { SearchIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * The site search: a plain GET form, so it works before any JavaScript loads. The field and the marigold button are
 * one control, so the group carries the focus ring and no part of it is drawn on marigold (MASTER.md).
 */
export function SearchForm({ className, defaultValue }: { className?: string; defaultValue?: string }) {
  return (
    <form role="search" action="/search" className={cn('flex', className)}>
      <label htmlFor="site-search" className="sr-only">
        Search books
      </label>
      <div className="flex min-w-0 flex-1 rounded-lg focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-focus [&_:focus-visible]:outline-none">
        <input
          id="site-search"
          name="q"
          type="search"
          required
          minLength={2}
          maxLength={100}
          defaultValue={defaultValue}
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
    </form>
  );
}
