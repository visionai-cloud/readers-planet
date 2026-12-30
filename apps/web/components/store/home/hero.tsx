import type { CategoryNode } from '@rp/shared/catalog';
import Link from 'next/link';
import { LinkPending } from '@/components/store/link-pending';
import { SearchBox } from '@/components/store/search-box';
import { booksHref, categoryHref } from '@/lib/routes';
import { LibraryScene } from './library-scene';

/** Departments beside Bestsellers under the search, in the order staff set. */
const POPULAR = 3;

const CHIP =
  'relative inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-line-strong/50 bg-soft px-4 text-sm font-semibold whitespace-nowrap hover:bg-brand-soft';

/** The top of the home page: the promise, the search, a few ways in, and the library. */
export function Hero({ categories }: { categories: CategoryNode[] }) {
  return (
    <section className="mx-auto max-w-[1280px] px-4 pt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.04fr)] lg:items-center lg:gap-8 lg:px-8 lg:pt-3">
      <div className="min-w-0">
        <h1 className="font-serif text-[44px] leading-[1.02] font-[650] tracking-[-0.022em] lg:text-[80px]">
          Every book <br />
          is a world.
        </h1>
        <p className="mt-3.5 max-w-[520px] text-[17px] text-ink-3 lg:mt-6 lg:text-xl lg:leading-[1.5]">
          New and imported books, Urdu literature and exam prep, delivered anywhere in Pakistan. Pay cash when they
          arrive.
        </p>
        <SearchBox large className="mt-5 max-w-[600px] lg:mt-7" />
        <nav aria-label="Popular" className="mt-4 flex items-center gap-2.5 lg:mt-5">
          <span aria-hidden className="shrink-0 text-sm font-semibold text-ink-3">
            Popular
          </span>
          <ul className="relative -mr-4 flex min-w-0 gap-2.5 overflow-x-auto pr-4 [scrollbar-width:none] lg:mr-0 lg:flex-wrap lg:overflow-visible lg:pr-0 [&::-webkit-scrollbar]:hidden">
            <li className="shrink-0">
              <Link href={booksHref({ sort: 'bestselling' })} className={CHIP}>
                Bestsellers
                <LinkPending />
              </Link>
            </li>
            {categories.slice(0, POPULAR).map((c) => (
              <li key={c.path} className="shrink-0">
                <Link href={categoryHref(c.path)} className={CHIP}>
                  {c.name}
                  {c.nameUr && (
                    <span lang="ur" dir="rtl" className="font-urdu text-[13px] leading-[1.6] text-brand">
                      {c.nameUr}
                    </span>
                  )}
                  <LinkPending />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <LibraryScene className="-mx-4 mt-3 lg:mx-0 lg:mt-0" />
    </section>
  );
}
