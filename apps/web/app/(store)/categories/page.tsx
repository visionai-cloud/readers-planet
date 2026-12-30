import type { Metadata } from 'next';
import { CategoryFinder } from '@/components/store/category-finder';
import { DepartmentSection } from '@/components/store/department-section';
import { Breadcrumbs } from '@/components/store/listing/breadcrumbs';
import { getNavCategories } from '@/lib/api';
import { categoryCount } from '@/lib/categories';
import { CATEGORIES_HREF } from '@/lib/routes';
import { breadcrumbJsonLd, jsonLd, siteUrl } from '@/lib/site';

export const metadata: Metadata = {
  title: 'All categories',
  description:
    'Every shelf at Readers Planet: fiction, Urdu books, non-fiction, children’s, exam and academic, Islamic.',
};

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
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="flex flex-col gap-1.5">
          <Breadcrumbs trail={TRAIL} />
          <h1 className="font-serif text-[30px] leading-[1.15] font-bold tracking-[-0.02em] lg:text-[40px]">
            All categories
          </h1>
          <p className="text-[15px] text-ink-3">
            {categoryCount(categories)} categories in {categories.length} departments
          </p>
        </div>
        {/* Clear of the header's search, which ends the breadcrumb's line. */}
        <div className="max-lg:basis-full lg:pt-6">
          <CategoryFinder categories={categories} />
        </div>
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
        <DepartmentSection key={c.path} dept={c} />
      ))}
    </div>
  );
}
