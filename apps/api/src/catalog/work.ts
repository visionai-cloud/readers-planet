import type { PrismaClient } from '@rp/db';
import { availabilityOf, effectivePrice, goodreadsOf, type ContributorRole, type WorkDetail } from '@rp/shared/catalog';
import { breadcrumbOf, type VisibleCategory } from './categories';
import { visibleWork } from './visibility';

type EditionRow = Parameters<typeof availabilityOf>[0] & {
  id: string;
  isDefault: boolean;
  pricePaisa: number;
  salePricePaisa: number | null;
};
/** Editions that can be bought first, then the default, then the cheapest (the same order as listing cards). */
const byDisplayOrder = (a: EditionRow, b: EditionRow) =>
  Number(availabilityOf(b).canBuy) - Number(availabilityOf(a).canBuy) ||
  Number(b.isDefault) - Number(a.isDefault) ||
  effectivePrice(a).pricePaisa - effectivePrice(b).pricePaisa ||
  a.id.localeCompare(b.id);

const person = (c: { contributor: { slug: string; name: string }; role: ContributorRole }) => ({
  slug: c.contributor.slug,
  name: c.contributor.name,
  role: c.role,
});

/** The current web address of a visible book that used to live at `slug` (staff renamed it), or null. */
export async function movedWork(db: PrismaClient, slug: string, visible: VisibleCategory[]): Promise<string | null> {
  const visibleIds = visible.map((c) => c.id);
  const [hit] = await db.$queryRaw<{ slug: string }[]>`
    SELECT w.slug FROM "WorkSlug" o JOIN "Work" w ON w.id = o."workId"
    WHERE o.slug = ${slug} AND ${visibleWork('w', visibleIds)}`;
  return hit?.slug ?? null;
}

/** A work's page: every live edition, linked original and translations, contributors, breadcrumb, series. */
export async function getWork(db: PrismaClient, slug: string, visible: VisibleCategory[]): Promise<WorkDetail | null> {
  const visibleIds = visible.map((c) => c.id);
  // Cheap check first, so hidden books and old links don't load the whole graph only to return 404.
  const [hit] = await db.$queryRaw<{ id: string }[]>`
    SELECT w.id FROM "Work" w WHERE w.slug = ${slug} AND ${visibleWork('w', visibleIds)}`;
  if (!hit) return null;

  const w = await db.work.findUnique({
    where: { id: hit.id },
    include: {
      contributors: { orderBy: { position: 'asc' }, include: { contributor: true } },
      editions: {
        where: { isActive: true },
        include: {
          publisher: true,
          contributors: { orderBy: { position: 'asc' }, include: { contributor: true } },
          samplePages: {
            orderBy: [{ position: 'asc' }, { id: 'asc' }],
            select: { id: true, path: true, caption: true },
          },
        },
      },
      categories: { include: { category: true } },
      series: { include: { series: true } },
      originalWork: true,
      derivedWorks: {
        where: { isActive: true },
        orderBy: [{ title: 'asc' }, { id: 'asc' }],
        include: { editions: { where: { isActive: true }, include: { publisher: true } } },
      },
    },
  });
  if (!w) return null;
  // Linked originals and translations pass the same visibility rule (visibility.ts).
  const linked = [...(w.originalWorkId ? [w.originalWorkId] : []), ...w.derivedWorks.map((d) => d.id)];
  const shown = new Set(
    linked.length === 0
      ? []
      : (
          await db.$queryRaw<{ id: string }[]>`
            SELECT w.id FROM "Work" w WHERE w.id = ANY(${linked}::uuid[]) AND ${visibleWork('w', visibleIds)}`
        ).map((r) => r.id),
  );
  const visibleSet = new Set(visibleIds);

  // Ordered by path so the fallback breadcrumb (when the primary category is hidden) is the same on every request.
  const cats = w.categories
    .filter((c) => visibleSet.has(c.categoryId))
    .sort((a, b) => a.category.path.localeCompare(b.category.path));
  const primary = cats.find((c) => c.isPrimary) ?? cats[0];
  const breadcrumb = primary ? breadcrumbOf(visible, primary.category.path) : [];
  const publisher = (p: { slug: string; name: string } | null) => (p ? { slug: p.slug, name: p.name } : null);
  const original = w.originalWork && shown.has(w.originalWork.id) ? w.originalWork : null;

  return {
    slug: w.slug,
    title: w.title,
    titleUr: w.titleUr,
    description: w.description,
    rating: goodreadsOf(w),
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
      videoUrl: e.videoUrl,
      samplePages: e.samplePages,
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
    translations: w.derivedWorks
      .filter((d) => shown.has(d.id))
      .map((d) => ({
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
