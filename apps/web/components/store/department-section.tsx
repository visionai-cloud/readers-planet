import type { CategoryNode } from '@rp/shared/catalog';
import Link from 'next/link';
import { allOf, bookCount } from '@/lib/categories';
import { categoryHref } from '@/lib/routes';

const count = new Intl.NumberFormat('en');

/**
 * One department on the All categories page (design: AllCategories.dc.html): its shelves, each with the shelves inside
 * it listed underneath. Deeper levels are on each shelf's own page.
 */
export function DepartmentSection({ dept }: { dept: CategoryNode }) {
  return (
    <section
      id={dept.path}
      aria-labelledby={`${dept.path}-title`}
      className="flex scroll-mt-4 flex-col gap-[18px] border-b border-line pb-7"
    >
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1.5">
        <h2 id={`${dept.path}-title`} className="font-serif text-[26px] font-semibold">
          <Link href={categoryHref(dept.path)} className="hover:underline">
            {dept.name}
          </Link>
        </h2>
        {dept.nameUr && (
          <span lang="ur" dir="rtl" className="font-urdu text-lg leading-[1.6] text-ink-3">
            {dept.nameUr}
          </span>
        )}
        <span className="text-sm text-ink-3">{bookCount(dept.workCount)}</span>
      </div>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(220px,100%),1fr))] gap-x-7 gap-y-[22px]">
        <li>
          <Link
            href={categoryHref(dept.path)}
            className="flex min-h-11 items-center font-bold hover:underline lg:min-h-0"
          >
            {allOf(dept.name)}
          </Link>
        </li>
        {dept.children.map((sub) => (
          <li key={sub.path} className="flex flex-col gap-2 lg:gap-1.5">
            <Link
              href={categoryHref(sub.path)}
              className="flex min-h-11 items-center gap-2 text-[15px] font-bold hover:underline lg:min-h-0"
            >
              {sub.name}
              <span className="text-[13px] font-normal text-ink-3">
                {count.format(sub.workCount)}
                <span className="sr-only"> {sub.workCount === 1 ? 'book' : 'books'}</span>
              </span>
            </Link>
            {sub.children.length > 0 && (
              // Phones: 44 px targets, 8 px apart (design system); desktop: the design's tighter list.
              <ul className="flex flex-col gap-2 lg:gap-1.5">
                {sub.children.map((leaf) => (
                  <li key={leaf.path}>
                    <Link
                      href={categoryHref(leaf.path)}
                      className="flex min-h-11 items-center text-sm text-ink-2 hover:text-ink hover:underline lg:min-h-0"
                    >
                      {leaf.name}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
