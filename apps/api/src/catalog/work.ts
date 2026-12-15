import type { PrismaClient } from '@rp/db';
import { availabilityOf, effectivePrice } from '@rp/shared/catalog';
import { breadcrumbOf, type VisibleCategory } from './categories';

type EditionRow = {
  id: string;
  isDefault: boolean;
  pricePaisa: number;
  salePricePaisa: number | null;
};
/** Default edition first, then cheapest. */
const byDisplayOrder = (a: EditionRow, b: EditionRow) =>
  Number(b.isDefault) - Number(a.isDefault) ||
  effectivePrice(a).pricePaisa - effectivePrice(b).pricePaisa ||
  a.id.localeCompare(b.id);

const person = (c: { contributor: { slug: string; name: string }; role: string }) => ({
  slug: c.contributor.slug,
  name: c.contributor.name,
  role: c.role,
});

/** A work's page: every live edition, linked original and translations, contributors, breadcrumb, series. */
export async function getWork(db: PrismaClient, slug: string, visible: VisibleCategory[]) {
  const w = await db.work.findFirst({
    where: { slug, isActive: true },
    include: {
      contributors: { orderBy: { position: 'asc' }, include: { contributor: true } },
      editions: {
        where: { isActive: true },
        include: { publisher: true, contributors: { orderBy: { position: 'asc' }, include: { contributor: true } } },
      },
      categories: { include: { category: true } },
      series: { include: { series: true } },
      originalWork: {
        include: {
          editions: { where: { isActive: true }, select: { id: true } },
          categories: { select: { categoryId: true } },
        },
      },
      derivedWorks: {
        where: { isActive: true },
        orderBy: [{ title: 'asc' }, { id: 'asc' }],
        include: {
          editions: { where: { isActive: true }, include: { publisher: true } },
          categories: { select: { categoryId: true } },
        },
      },
    },
  });
  // The same rule as the listing: an active work, with a live edition, in at least one visible category.
  // Hiding a category must hide its books at their own URLs too.
  const visibleIds = new Set(visible.map((c) => c.id));
  const isVisible = (x: { editions: unknown[]; categories: { categoryId: string }[] }) =>
    x.editions.length > 0 && x.categories.some((c) => visibleIds.has(c.categoryId));
  if (!w || !isVisible(w)) return null;

  // Ordered by path so the fallback breadcrumb (when the primary category is hidden) is the same on every request.
  const cats = w.categories
    .filter((c) => visibleIds.has(c.categoryId))
    .sort((a, b) => a.category.path.localeCompare(b.category.path));
  const primary = cats.find((c) => c.isPrimary) ?? cats[0];
  const breadcrumb = primary ? breadcrumbOf(visible, primary.category.path) : [];
  const publisher = (p: { slug: string; name: string } | null) => (p ? { slug: p.slug, name: p.name } : null);
  const original = w.originalWork?.isActive && isVisible(w.originalWork) ? w.originalWork : null;

  return {
    slug: w.slug,
    title: w.title,
    titleUr: w.titleUr,
    description: w.description,
    originalLanguage: w.originalLanguage,
    contributors: w.contributors.map(person),
    editions: [...w.editions].sort(byDisplayOrder).map((e) => ({
      id: e.id,
      isbn13: e.isbn13,
      titleAsPrinted: e.titleAsPrinted,
      titleAsPrintedUr: e.titleAsPrintedUr,
      languageCode: e.languageCode,
      format: e.format,
      publisher: publisher(e.publisher),
      editionStatement: e.editionStatement,
      publishedOn: e.publishedOn ? e.publishedOn.toISOString().slice(0, 10) : null,
      pages: e.pages,
      widthMm: e.widthMm,
      heightMm: e.heightMm,
      weightGrams: e.weightGrams,
      coverPath: e.coverPath,
      isDefault: e.isDefault,
      price: effectivePrice(e),
      availability: availabilityOf(e),
      contributors: e.contributors.map(person),
    })),
    original: original
      ? {
          slug: original.slug,
          title: original.title,
          titleUr: original.titleUr,
          originalLanguage: original.originalLanguage,
        }
      : null,
    translations: w.derivedWorks.filter(isVisible).map((d) => ({
      slug: d.slug,
      title: d.title,
      titleUr: d.titleUr,
      originalLanguage: d.originalLanguage,
      relationType: d.relationType,
      editions: [...d.editions].sort(byDisplayOrder).map((e) => ({
        id: e.id,
        format: e.format,
        languageCode: e.languageCode,
        publisher: publisher(e.publisher),
        price: effectivePrice(e),
        availability: availabilityOf(e),
      })),
    })),
    categories: cats.map((c) => ({ path: c.category.path, name: c.category.name, isPrimary: c.isPrimary })),
    breadcrumb,
    series: w.series.map((s) => ({ slug: s.series.slug, name: s.series.name, position: s.position })),
  };
}
