import type { Metadata } from 'next';
import Link from 'next/link';
import { Breadcrumbs } from '@/components/store/listing/breadcrumbs';
import { getNavCategories } from '@/lib/api';
import { allOf, categoryCount } from '@/lib/categories';
import { CATEGORIES_HREF, categoryHref } from '@/lib/routes';
import { breadcrumbJsonLd, jsonLd, siteUrl } from '@/lib/site';

export const metadata: Metadata = {
  title: 'All categories',
  description:
    'Every shelf at Readers Planet: fiction, Urdu books, non-fiction, children’s, exam and academic, Islamic.',
};

const count = new Intl.NumberFormat('en');
const TRAIL = [
  { name: 'Home', path: '/' },
  { name: 'All categories', path: CATEGORIES_HREF },
];

/** Every category with books, by department (design: AllCategories.dc.html). */
export default async function AllCategoriesPage() {
  const categories = await getNavCategories();
  return (
    <div className="mx-auto flex max-w-[1280px] flex-col gap-7 px-4 pt-4 pb-12 lg:px-8 lg:pt-7 lg:pb-[72px]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbJsonLd(siteUrl(), TRAIL)) }}
      />
      <div className="flex flex-col gap-1.5">
        <Breadcrumbs trail={TRAIL} />
        <h1 className="font-serif text-[30px] leading-[1.15] font-bold tracking-[-0.02em] lg:text-[40px]">
          All categories
        </h1>
        <p className="text-[15px] text-ink-3">
          {categoryCount(categories)} categories in {categories.length} departments
        </p>
      </div>

      <nav aria-label="Jump to department" className="flex flex-wrap gap-2 border-y border-line py-3.5">
        {categories.map((c) => (
          <a
            key={c.path}
            href={`#${c.path}`}
            className="inline-flex min-h-10 items-center rounded-full border border-input bg-surface px-3.5 text-sm font-medium hover:bg-soft"
          >
            {c.name}
          </a>
        ))}
      </nav>

      {categories.map((c) => (
        <section
          key={c.path}
          id={c.path}
          aria-labelledby={`${c.path}-title`}
          className="flex scroll-mt-4 flex-col gap-[18px] border-b border-line pb-7"
        >
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1.5">
            <h2 id={`${c.path}-title`} className="font-serif text-[26px] font-semibold">
              <Link href={categoryHref(c.path)} className="hover:underline">
                {c.name}
              </Link>
            </h2>
            {c.nameUr && (
              <span lang="ur" dir="rtl" className="font-urdu text-lg leading-[1.6] text-ink-3">
                {c.nameUr}
              </span>
            )}
            <span className="text-sm text-ink-3">{count.format(c.workCount)} books</span>
          </div>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(220px,100%),1fr))] gap-x-7 gap-y-1">
            <li>
              <Link href={categoryHref(c.path)} className="flex min-h-11 items-center font-bold hover:underline">
                {allOf(c.name)}
              </Link>
            </li>
            {c.children.map((sub) => (
              <li key={sub.path}>
                <Link
                  href={categoryHref(sub.path)}
                  className="flex min-h-11 items-center gap-2 text-[15px] text-ink-2 hover:underline"
                >
                  {sub.name}
                  <span className="text-[13px] text-ink-3">
                    {count.format(sub.workCount)}
                    <span className="sr-only"> books</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
