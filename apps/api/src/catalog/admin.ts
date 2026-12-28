import { Prisma, type PrismaClient } from '@rp/db';
import { searchTerm, slugify, type SearchTerm } from '@rp/shared';
import { goodreadsOf } from '@rp/shared/catalog';
import {
  saleProblem,
  type AdminEdition,
  type AdminWork,
  type AdminWorkList,
  type AdminWorksQuery,
  type BulkWorksInput,
  type BulkWorksResult,
  type EditionInput,
  type EditionPatch,
  type EditionStock,
  type WorkInput,
  type WorkPatch,
  LOW_STOCK,
  MAX_EXTRA_CATEGORIES,
  salePriceFor,
} from '@rp/shared/catalog-admin';
import { ApiProblem } from '../errors';
import { contributorMatch, contributorScore } from './search';

const { sql, empty } = Prisma;
type Tx = Prisma.TransactionClient;

// The admin catalog: staff create and edit books (works) and their editions. Nothing is deleted: a book or edition is
// hidden instead (orders keep pointing at editions). Every rule the database enforces is checked here first, so staff
// get an answer naming the field rather than a database error.

export const conflict = (field: string, message: string) =>
  new ApiProblem(409, 'CONFLICT', message, [{ path: `body.${field}`, message }]);
export const invalid = (field: string, message: string) =>
  new ApiProblem(400, 'VALIDATION_FAILED', 'Some fields are invalid.', [{ path: `body.${field}`, message }]);
export const notFound = (what: string) => new ApiProblem(404, 'NOT_FOUND', `${what} not found`);

/** YYYY-MM-DD to a date-only value, and back. */
const toDate = (day: string | null | undefined) => (day == null ? day : new Date(`${day}T00:00:00Z`));
const fromDate = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null);

/** Where each table's slugs are, old addresses included: a new book or person never takes one that redirects. */
const SLUGS = {
  Work: sql`(SELECT slug FROM "Work" UNION ALL SELECT slug FROM "WorkSlug")`,
  Contributor: sql`(SELECT slug FROM "Contributor" UNION ALL SELECT slug FROM "ContributorSlug")`,
  Publisher: sql`(SELECT slug FROM "Publisher")`,
};

/**
 * `base`, or `base-N` with N one past the highest number in use: one query, whatever the table holds. Slugs are
 * [a-z0-9-], so `base` needs no escaping in the pattern.
 */
export async function freeSlug(db: PrismaClient | Tx, table: keyof typeof SLUGS, base: string) {
  const slugs = SLUGS[table];
  const pattern = `^${base}-([0-9]{1,9})$`; // 9 digits fit an int
  const [row] = await db.$queryRaw<{ exact: boolean | null; n: number | null }[]>`
    SELECT bool_or(s.slug = ${base}) AS exact, max(substring(s.slug from ${pattern})::int) AS n
    FROM ${slugs} AS s WHERE s.slug = ${base} OR s.slug ~ ${pattern}`;
  if (!row?.exact) return base;
  return `${base}-${Math.max(row.n ?? 1, 1) + 1}`;
}

/** The book that has, or had, this web address. */
async function slugOwner(db: PrismaClient, slug: string) {
  const [current, old] = await Promise.all([
    db.work.findUnique({ where: { slug }, select: { id: true } }),
    db.workSlug.findUnique({ where: { slug }, select: { workId: true } }),
  ]);
  return current?.id ?? old?.workId ?? null;
}

const editionInclude = {
  publisher: { select: { id: true, name: true } },
  supplier: { select: { id: true, name: true } },
  samplePages: {
    orderBy: [{ position: 'asc' }, { id: 'asc' }],
    select: { id: true, path: true, caption: true },
  },
} satisfies Prisma.EditionInclude;
type EditionRow = Prisma.EditionGetPayload<{ include: typeof editionInclude }>;

function toAdminEdition(e: EditionRow): AdminEdition {
  return {
    id: e.id,
    titleAsPrinted: e.titleAsPrinted,
    titleAsPrintedUr: e.titleAsPrintedUr,
    languageCode: e.languageCode,
    format: e.format,
    publisher: e.publisher,
    supplier: e.supplier,
    isbn13: e.isbn13,
    editionStatement: e.editionStatement,
    publishedOn: fromDate(e.publishedOn),
    pages: e.pages,
    widthMm: e.widthMm,
    heightMm: e.heightMm,
    weightGrams: e.weightGrams,
    coverPath: e.coverPath,
    videoUrl: e.videoUrl,
    samplePages: e.samplePages,
    pricePaisa: e.pricePaisa,
    salePricePaisa: e.salePricePaisa,
    stockQty: e.stockQty,
    supply: e.supply,
    etaDays: e.etaDays,
    releaseDate: fromDate(e.releaseDate),
    isDefault: e.isDefault,
    isActive: e.isActive,
  };
}

/** A book with everything the editor shows. Null when there is no such book. */
export async function getAdminWork(db: PrismaClient, id: string): Promise<AdminWork | null> {
  const w = await db.work.findUnique({
    where: { id },
    include: {
      contributors: { orderBy: { position: 'asc' }, include: { contributor: true } },
      categories: { include: { category: true } },
      editions: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }], include: editionInclude },
    },
  });
  if (!w) return null;
  const category = (c: { category: { id: string; path: string; name: string } }) => ({
    id: c.category.id,
    path: c.category.path,
    name: c.category.name,
  });
  const primary = w.categories.find((c) => c.isPrimary);
  return {
    id: w.id,
    slug: w.slug,
    title: w.title,
    titleUr: w.titleUr,
    originalLanguage: w.originalLanguage,
    description: w.description,
    isActive: w.isActive,
    goodreads: goodreadsOf(w),
    createdAt: w.createdAt.toISOString(),
    updatedAt: w.updatedAt.toISOString(),
    contributors: w.contributors.map((c) => ({
      id: c.contributor.id,
      slug: c.contributor.slug,
      name: c.contributor.name,
      role: c.role,
    })),
    categories: {
      primary: primary ? category(primary) : null,
      others: w.categories
        .filter((c) => !c.isPrimary)
        .map(category)
        .sort((a, b) => a.path.localeCompare(b.path)),
    },
    editions: w.editions.map(toAdminEdition),
  };
}

/** Every referenced person and category must exist (a 400 naming the field otherwise). */
async function checkReferences(db: PrismaClient, input: Pick<WorkPatch, 'contributors' | 'categories'>) {
  if (input.contributors?.length) {
    const ids = [...new Set(input.contributors.map((c) => c.contributorId))];
    if ((await db.contributor.count({ where: { id: { in: ids } } })) !== ids.length) {
      throw invalid('contributors', 'A listed person does not exist');
    }
  }
  if (input.categories) {
    const ids = [input.categories.primary, ...input.categories.others];
    if ((await db.category.count({ where: { id: { in: ids } } })) !== ids.length) {
      throw invalid('categories', 'A listed category does not exist');
    }
  }
}

async function replaceLinks(tx: Tx, workId: string, input: Pick<WorkPatch, 'contributors' | 'categories'>) {
  if (input.contributors !== undefined) {
    await tx.workContributor.deleteMany({ where: { workId } });
    await tx.workContributor.createMany({
      data: input.contributors.map((c, position) => ({
        workId,
        contributorId: c.contributorId,
        role: c.role,
        position,
      })),
    });
  }
  if (input.categories !== undefined) {
    await tx.workCategory.deleteMany({ where: { workId } });
    if (input.categories) {
      const { primary, others } = input.categories;
      await tx.workCategory.createMany({
        data: [
          { workId, categoryId: primary, isPrimary: true },
          ...others.map((categoryId) => ({ workId, categoryId, isPrimary: false })),
        ],
      });
    }
  }
}

export async function createWork(db: PrismaClient, input: WorkInput): Promise<AdminWork> {
  const [, owner] = await Promise.all([checkReferences(db, input), input.slug ? slugOwner(db, input.slug) : null]);
  if (owner) throw conflict('slug', 'Another book has, or had, this web address');
  const slug = input.slug ?? (await freeSlug(db, 'Work', slugify(input.title) || 'book'));
  const id = await db.$transaction(async (tx) => {
    const work = await tx.work.create({
      data: {
        slug,
        title: input.title,
        titleUr: input.titleUr ?? null,
        originalLanguage: input.originalLanguage,
        description: input.description ?? null,
        isActive: input.isActive,
        goodreadsRating: input.goodreads?.rating ?? null,
        goodreadsCount: input.goodreads?.count ?? null,
      },
    });
    await replaceLinks(tx, work.id, input);
    return work.id;
  });
  return (await getAdminWork(db, id))!;
}

export async function updateWork(db: PrismaClient, id: string, patch: WorkPatch): Promise<AdminWork> {
  const [current, , owner] = await Promise.all([
    db.work.findUnique({ where: { id }, select: { slug: true } }),
    checkReferences(db, patch),
    patch.slug ? slugOwner(db, patch.slug) : null,
  ]);
  if (!current) throw notFound('Book');
  if (owner && owner !== id) throw conflict('slug', 'Another book has, or had, this web address');
  const { contributors, categories, goodreads, ...fields } = patch;
  await db.$transaction(async (tx) => {
    if (patch.slug && patch.slug !== current.slug) {
      // The old address keeps working (a 301 to the new one); going back to an old address takes it out of the list.
      await tx.workSlug.upsert({
        where: { slug: current.slug },
        create: { slug: current.slug, workId: id },
        update: {},
      });
      await tx.workSlug.deleteMany({ where: { slug: patch.slug, workId: id } });
    }
    await tx.work.update({
      where: { id },
      data: {
        ...fields,
        ...(goodreads !== undefined
          ? { goodreadsRating: goodreads?.rating ?? null, goodreadsCount: goodreads?.count ?? null }
          : {}),
      },
    });
    await replaceLinks(tx, id, { contributors, categories });
  });
  return (await getAdminWork(db, id))!;
}

/**
 * Books ticked in the list, changed together in one transaction (design: books.html's bulk bar). Hide or show them; move
 * them to a category (it becomes their main one: the old main goes, extras stay) or add them to one (an extra, the main
 * one for a book with none; a book with the most extras it takes is left, and counted in `full`). Says how many changed,
 * were already as asked, or had gone; and how many shown books can't appear on the store after it: no category it shows
 * (`visible`), or no edition on sale.
 */
export async function bulkUpdateWorks(
  db: PrismaClient,
  { ids, action, categoryId, percent, stockQty }: BulkWorksInput,
  visible: Set<string>,
): Promise<BulkWorksResult> {
  const asked = [...new Set(ids)];
  if (categoryId && !(await db.category.findUnique({ where: { id: categoryId }, select: { id: true } }))) {
    throw invalid('categoryId', 'This category does not exist');
  }
  return db.$transaction(async (tx) => {
    const works = await tx.work.findMany({
      where: { id: { in: asked } },
      select: { id: true, isActive: true, categories: { select: { categoryId: true, isPrimary: true } } },
    });
    let changed: string[];
    let full = 0;
    let noEditions = 0;
    if (action === 'hide' || action === 'show') {
      const show = action === 'show';
      changed = works.filter((w) => w.isActive !== show).map((w) => w.id);
      await tx.work.updateMany({ where: { id: { in: changed } }, data: { isActive: show } });
    } else if (action === 'move') {
      const target = categoryId!;
      changed = works.filter((w) => !w.categories.some((c) => c.isPrimary && c.categoryId === target)).map((w) => w.id);
      // The old main goes first: a book has one main category at a time (a partial unique index).
      await tx.workCategory.deleteMany({ where: { workId: { in: changed }, isPrimary: true } });
      await tx.workCategory.updateMany({
        where: { workId: { in: changed }, categoryId: target },
        data: { isPrimary: true },
      });
      await tx.workCategory.createMany({
        data: changed.map((workId) => ({ workId, categoryId: target, isPrimary: true })),
        skipDuplicates: true,
      });
    } else if (action === 'sale' || action === 'end-sale' || action === 'stock') {
      // Every edition, shown or not: the whole book is on sale (a hand-set sale price is replaced) or none of it, or has
      // the stock count staff set (set outright, unlike the list's own box, which checks the count staff saw).
      // Locked first, in id order, as checkout and restocking lock editions: in any other order, an order taking the
      // same editions meanwhile could deadlock with this, and Postgres would cancel one of the two. Locked, the counts
      // read here are the ones written.
      const editions = await tx.$queryRaw<
        { id: string; workId: string; pricePaisa: number; salePricePaisa: number | null; stockQty: number }[]
      >`
        SELECT id, "workId", "pricePaisa", "salePricePaisa", "stockQty" FROM "Edition"
        WHERE "workId" = ANY(${works.map((w) => w.id)}::uuid[]) ORDER BY id FOR UPDATE`;
      const withEditions = new Set(editions.map((e) => e.workId));
      noEditions = works.filter((w) => !withEditions.has(w.id)).length;
      if (action === 'stock') {
        const moving = editions.filter((e) => e.stockQty !== stockQty);
        await tx.edition.updateMany({ where: { id: { in: moving.map((e) => e.id) } }, data: { stockQty } });
        changed = [...new Set(moving.map((e) => e.workId))];
      } else {
        const priced = editions.map((e) => ({
          ...e,
          to: action === 'sale' ? salePriceFor(e.pricePaisa, percent!) : null,
        }));
        const moving = priced.filter((e) => e.salePricePaisa !== e.to);
        for (const e of moving) await tx.edition.update({ where: { id: e.id }, data: { salePricePaisa: e.to } });
        changed = [...new Set(moving.map((e) => e.workId))];
      }
    } else {
      const target = categoryId!;
      const missingIt = works.filter((w) => !w.categories.some((c) => c.categoryId === target));
      // The book editor takes no more extras than this: a book past it couldn't be saved there.
      const room = missingIt.filter(
        (w) => w.categories.filter((c) => !c.isPrimary).length < MAX_EXTRA_CATEGORIES || w.categories.length === 0,
      );
      full = missingIt.length - room.length;
      changed = room.map((w) => w.id);
      await tx.workCategory.createMany({
        data: room.map((w) => ({ workId: w.id, categoryId: target, isPrimary: w.categories.length === 0 })),
      });
    }
    // Shown books that can't appear on the store as they are now, after a change to where they show (a hidden one is
    // off it anyway; a price or a stock count changes nothing there).
    const offStore =
      action === 'hide' || action === 'sale' || action === 'end-sale' || action === 'stock'
        ? 0
        : await tx.work.count({
            where: {
              id: { in: works.map((w) => w.id) },
              isActive: true,
              OR: [
                { categories: { none: { categoryId: { in: [...visible] } } } },
                { editions: { none: { isActive: true } } },
              ],
            },
          });
    return {
      changed: changed.length,
      unchanged: works.length - changed.length - full - noEditions,
      missing: asked.length - works.length,
      offStore,
      full,
      noEditions,
    };
  });
}

/** Checks a publisher, a supplier and an ISBN before an edition is written. `self`: the edition being edited, if any. */
async function checkEditionReferences(
  db: PrismaClient,
  {
    publisherId,
    supplierId,
    isbn13,
  }: { publisherId?: string | null; supplierId?: string | null; isbn13?: string | null },
  self?: string,
) {
  if (publisherId && !(await db.publisher.findUnique({ where: { id: publisherId }, select: { id: true } }))) {
    throw invalid('publisherId', 'This publisher does not exist');
  }
  if (supplierId && !(await db.supplier.findUnique({ where: { id: supplierId }, select: { id: true } }))) {
    throw invalid('supplierId', 'This supplier does not exist');
  }
  if (isbn13) {
    const owner = await db.edition.findUnique({ where: { isbn13 }, select: { id: true } });
    if (owner && owner.id !== self) throw conflict('isbn13', 'Another edition has this ISBN');
  }
}

/** Edition fields for Prisma: the YYYY-MM-DD dates as dates, everything else as given (a create keeps its types). */
function editionData<T extends EditionPatch>({ publishedOn, releaseDate, ...rest }: T) {
  return {
    ...rest,
    ...(publishedOn !== undefined ? { publishedOn: toDate(publishedOn) } : {}),
    ...(releaseDate !== undefined ? { releaseDate: toDate(releaseDate) } : {}),
  };
}

/** A new edition of a book. A book's first edition is its default; a new default replaces the old one. */
export async function createEdition(db: PrismaClient, workId: string, input: EditionInput): Promise<AdminEdition> {
  const [work] = await Promise.all([
    db.work.findUnique({ where: { id: workId }, select: { id: true } }),
    checkEditionReferences(db, input),
  ]);
  if (!work) throw notFound('Book');
  const edition = await db.$transaction(async (tx) => {
    const isFirst = (await tx.edition.count({ where: { workId } })) === 0;
    const isDefault = input.isDefault || isFirst;
    if (isDefault) await tx.edition.updateMany({ where: { workId, isDefault: true }, data: { isDefault: false } });
    return tx.edition.create({ data: { ...editionData(input), workId, isDefault }, include: editionInclude });
  });
  return toAdminEdition(edition);
}

/** A change to an edition. A sale price is checked against the price after the change. */
export async function updateEdition(db: PrismaClient, id: string, patch: EditionPatch): Promise<AdminEdition> {
  const [current] = await Promise.all([
    db.edition.findUnique({ where: { id } }),
    checkEditionReferences(db, patch, id),
  ]);
  if (!current) throw notFound('Edition');
  // A book keeps one default edition: it moves by making another the default, never by unticking this one.
  if (patch.isDefault === false && current.isDefault) {
    throw invalid('isDefault', 'Make another edition the default instead');
  }
  const problem = saleProblem({
    pricePaisa: patch.pricePaisa ?? current.pricePaisa,
    salePricePaisa: patch.salePricePaisa !== undefined ? patch.salePricePaisa : current.salePricePaisa,
  });
  if (problem) throw invalid('salePricePaisa', problem);
  const edition = await db.$transaction(async (tx) => {
    if (patch.isDefault) {
      await tx.edition.updateMany({
        where: { workId: current.workId, isDefault: true, id: { not: id } },
        data: { isDefault: false },
      });
    }
    return tx.edition.update({ where: { id }, data: editionData(patch), include: editionInclude });
  });
  return toAdminEdition(edition);
}

/**
 * Sets an edition's stock from the books list, only while it is still the count staff saw (`was`): an order may have
 * taken a copy since the list was loaded. `{ changed }` gives the count as it is now.
 */
export async function setEditionStock(
  db: PrismaClient,
  id: string,
  { stockQty, was }: EditionStock,
): Promise<{ edition: AdminEdition } | { changed: number }> {
  const { count } = await db.edition.updateMany({ where: { id, stockQty: was }, data: { stockQty } });
  const edition = await db.edition.findUnique({ where: { id }, include: editionInclude });
  if (!edition) throw notFound('Edition');
  return count === 1 ? { edition: toAdminEdition(edition) } : { changed: edition.stockQty };
}

/**
 * Books matching staff's search, hidden ones included: title or printed title (English, or Urdu folded as the store's
 * search folds it), an author's name or other spelling, or an ISBN in any form (hidden editions too). The store's search
 * (search.ts) skips hidden editions; staff need them.
 */
async function searchAdminWorks(db: PrismaClient, q: string): Promise<string[]> {
  const s = searchTerm(q);
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT w.id FROM "Work" w WHERE w.title ILIKE ${s.contains} OR app.urdu_fold(w."titleUr") ILIKE ${s.contains}
    UNION
    SELECT e."workId" FROM "Edition" e
    WHERE e."titleAsPrinted" ILIKE ${s.contains} OR app.urdu_fold(e."titleAsPrintedUr") ILIKE ${s.contains}
      ${s.isbn ? sql`OR e."isbn13" = ${s.isbn}` : empty}
    UNION
    SELECT wc."workId" FROM "WorkContributor" wc
    WHERE wc."contributorId" IN (SELECT c.id FROM "Contributor" c WHERE ${contributorMatch(s)})`;
  return rows.map((r) => r.id);
}

/** Names along each category path (`fiction/classics` → Fiction, Classics), from one query for every path given. */
async function categoryTrails(db: PrismaClient, paths: string[]): Promise<(path: string) => string[]> {
  const prefixes = (path: string) => path.split('/').map((_, i, parts) => parts.slice(0, i + 1).join('/'));
  const wanted = [...new Set(paths.flatMap(prefixes))];
  const rows = wanted.length
    ? await db.category.findMany({ where: { path: { in: wanted } }, select: { path: true, name: true } })
    : [];
  const names = new Map(rows.map((r) => [r.path, r.name]));
  return (path) => prefixes(path).map((p) => names.get(p) ?? p.split('/').at(-1)!);
}

/** Staff's book list: every book, hidden ones included, newest first; search by title, author or ISBN. */
export async function listAdminWorks(db: PrismaClient, q: AdminWorksQuery): Promise<AdminWorkList> {
  const stockedActive = { isActive: true, supply: 'STOCKED' as const };
  const ids = q.q ? await searchAdminWorks(db, q.q) : null;
  const where: Prisma.WorkWhereInput = {
    ...(q.status === 'active' ? { isActive: true } : q.status === 'hidden' ? { isActive: false } : {}),
    ...(q.stock === 'out' ? { editions: { some: { ...stockedActive, stockQty: 0 } } } : {}),
    ...(q.stock === 'low' ? { editions: { some: { ...stockedActive, stockQty: { gte: 1, lte: LOW_STOCK } } } } : {}),
    ...(ids ? { id: { in: ids } } : {}),
  };
  // Combined with a stock filter, both must hold (each may be met by a different edition, as each filter alone is).
  const bySupplier: Prisma.WorkWhereInput | null = q.supplier
    ? { editions: { some: { supplierId: q.supplier === 'none' ? null : q.supplier } } }
    : null;
  if (bySupplier) where.AND = [bySupplier];
  const [total, works] = await Promise.all([
    db.work.count({ where }),
    db.work.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
      include: {
        contributors: { where: { role: 'AUTHOR' }, orderBy: { position: 'asc' }, include: { contributor: true } },
        editions: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }], include: editionInclude },
        // The primary category, or else the first by path, as the store's book page has it (work.ts).
        categories: {
          orderBy: [{ isPrimary: 'desc' }, { category: { path: 'asc' } }],
          take: 1,
          select: { category: { select: { path: true } } },
        },
      },
    }),
  ]);
  const trail = await categoryTrails(
    db,
    works.flatMap((w) => w.categories.map((c) => c.category.path)),
  );
  return {
    items: works.map((w) => ({
      id: w.id,
      slug: w.slug,
      title: w.title,
      titleUr: w.titleUr,
      isActive: w.isActive,
      authors: w.contributors.map((c) => ({ id: c.contributor.id, name: c.contributor.name })),
      coverPath: w.editions.find((e) => e.coverPath)?.coverPath ?? null,
      category: w.categories[0] ? trail(w.categories[0].category.path) : null,
      editions: w.editions.map((e) => ({
        id: e.id,
        publisher: e.publisher,
        supplier: e.supplier,
        format: e.format,
        languageCode: e.languageCode,
        isbn13: e.isbn13,
        pricePaisa: e.pricePaisa,
        salePricePaisa: e.salePricePaisa,
        stockQty: e.stockQty,
        supply: e.supply,
        isActive: e.isActive,
        isDefault: e.isDefault,
      })),
    })),
    total,
    page: q.page,
    pageSize: q.pageSize,
    pageCount: Math.ceil(total / q.pageSize),
  };
}

/** People matching `q` by name, Urdu name or other spelling (folded, typo-tolerant, as the store's search), closest first. */
export async function findContributors(db: PrismaClient, q: string) {
  const s = searchTerm(q);
  return db.$queryRaw<{ id: string; slug: string; name: string; nameUr: string | null }[]>`
    SELECT c.id, c.slug, c.name, c."nameUr" FROM "Contributor" c
    WHERE ${contributorMatch(s)}
    ORDER BY ${contributorScore(s)} DESC, c.name LIMIT 20`;
}

export async function createContributor(
  db: PrismaClient,
  input: { name: string; nameUr?: string | null; aliases?: string[] },
) {
  const slug = await freeSlug(db, 'Contributor', slugify(input.name) || 'person');
  return db.contributor.create({
    data: { slug, name: input.name, nameUr: input.nameUr ?? null, aliases: input.aliases ?? [] },
    select: { id: true, slug: true, name: true, nameUr: true },
  });
}

/** Publishers whose name (or folded Urdu name) contains `q`; % and _ are taken literally. */
export function findPublishers(db: PrismaClient, q: string) {
  return db.$queryRaw<{ id: string; slug: string; name: string; nameUr: string | null }[]>`
    SELECT id, slug, name, "nameUr" FROM "Publisher" p WHERE ${publisherMatch(searchTerm(q))} ORDER BY name LIMIT 20`;
}

/** A publisher (alias `p`) whose name, or folded Urdu name, contains the search. */
export const publisherMatch = (s: SearchTerm) =>
  sql`(p.name ILIKE ${s.contains} OR app.urdu_fold(p."nameUr") ILIKE ${s.contains})`;

export async function createPublisher(db: PrismaClient, input: { name: string; nameUr?: string | null }) {
  const slug = await freeSlug(db, 'Publisher', slugify(input.name) || 'publisher');
  return db.publisher.create({
    data: { slug, name: input.name, nameUr: input.nameUr ?? null },
    select: { id: true, slug: true, name: true, nameUr: true },
  });
}
