import type { CategoryNode } from '@rp/shared/catalog';
import Link from 'next/link';
import { LinkPending } from '@/components/store/link-pending';
import { ShelfHeading } from '@/components/store/shelf';
import { bookCount } from '@/lib/categories';
import { CATEGORIES_HREF, categoryHref } from '@/lib/routes';

/** "Pick a world": every department, with how many books it holds. */
export function Departments({ categories }: { categories: CategoryNode[] }) {
  if (categories.length === 0) return null;
  return (
    <section aria-labelledby="worlds" className="pt-12 lg:mx-auto lg:max-w-[1280px] lg:px-8 lg:pt-20">
      <ShelfHeading id="worlds" title="Pick a world" note="Every shelf in the store" href={CATEGORIES_HREF} />
      <ul className="grid grid-cols-2 gap-2.5 px-4 lg:grid-cols-4 lg:gap-4 lg:px-0">
        {categories.map((c) => (
          <li key={c.path}>
            <Link
              href={categoryHref(c.path)}
              className="relative flex h-full min-h-[76px] flex-col justify-center gap-0.5 rounded-2xl border border-line-strong/60 bg-surface px-4 py-3 hover:bg-soft lg:min-h-[92px] lg:px-5"
            >
              <span className="flex flex-wrap items-baseline gap-x-2 font-serif text-[17px] leading-tight font-[620] lg:text-xl">
                {c.name}
                {c.nameUr && (
                  <span lang="ur" dir="rtl" className="font-urdu text-sm leading-[1.5] text-brand">
                    {c.nameUr}
                  </span>
                )}
              </span>
              <span className="text-sm text-ink-3">{bookCount(c.workCount)}</span>
              <LinkPending />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
