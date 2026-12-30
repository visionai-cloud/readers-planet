import { buttonVariants } from '@/components/ui/button';
import { REQUEST_BOOK_HREF } from '@/lib/routes';

/** "Can't find a book?": the title typed here is filled in on Request a book. A plain form: it works without script. */
export function RequestBand() {
  return (
    <section aria-labelledby="request" className="below-fold mx-auto max-w-[1280px] px-4 pt-12 lg:px-8 lg:pt-20">
      <div className="grid items-center gap-5 rounded-3xl border border-line-strong/50 px-5 py-7 lg:grid-cols-2 lg:gap-10 lg:rounded-[28px] lg:px-12 lg:py-11">
        <div>
          <h2 id="request" className="font-serif text-[27px] leading-[1.1] font-[650] tracking-tight lg:text-[34px]">
            Can’t find a book?
          </h2>
          <p className="mt-2 text-[17px] text-ink-3">Tell us the title or author, and we’ll look for it.</p>
        </div>
        <form
          action={REQUEST_BOOK_HREF}
          method="get"
          className="flex flex-col gap-2.5 sm:flex-row sm:rounded-full sm:border-[1.5px] sm:border-input sm:p-1.5"
        >
          <label htmlFor="request-title" className="sr-only">
            Book title or author
          </label>
          <input
            id="request-title"
            name="title"
            maxLength={300}
            autoComplete="off"
            placeholder="Book title or author"
            className="h-[52px] min-w-0 rounded-full border-[1.5px] border-input bg-transparent px-5 placeholder:text-ink-3 sm:h-12 sm:flex-1 sm:border-0"
          />
          <button type="submit" className={buttonVariants({ className: 'h-[52px] sm:h-12' })}>
            Request a book
          </button>
        </form>
      </div>
    </section>
  );
}
