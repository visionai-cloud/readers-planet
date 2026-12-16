import { Prisma, type PrismaClient } from '@rp/db';
import { searchTerm, slugify } from '@rp/shared';
import {
  saleProblem,
  type AdminEdition,
  type AdminWork,
  type AdminWorkList,
  type AdminWorksQuery,
  type EditionInput,
  type EditionPatch,
  type WorkInput,
  type WorkPatch,
  LOW_STOCK,
} from '@rp/shared/catalog-admin';
import { ApiProblem } from '../errors';
import { contributorMatch, contributorScore } from './search';

const { sql, empty } = Prisma;
type Tx = Prisma.TransactionClient;

// The admin catalog: staff create and edit books (works) and their editions. Nothing is deleted: a book or edition is
// hidden instead (orders keep pointing at editions). Every rule the database enforces is checked here first, so staff
// get an answer naming the field rather than a database error.

const conflict = (field: string, message: string) =>
  new ApiProblem(409, 'CONFLICT', message, [{ path: `body.${field}`, message }]);
const invalid = (field: string, message: string) =>
  new ApiProblem(400, 'VALIDATION_FAILED', 'Some fields are invalid.', [{ path: `body.${field}`, message }]);
export const notFound = (what: string) => new ApiProblem(404, 'NOT_FOUND', `${what} not found`);

/** YYYY-MM-DD to a date-only value, and back. */
const toDate = (day: string | null | undefined) => (day == null ? day : new Date(`${day}T00:00:00Z`));
const fromDate = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null);

/**
 * `base`, or `base-N` with N one past the highest number in use: one query, whatever the table holds. Slugs are
 * [a-z0-9-], so `base` needs no escaping in the pattern. For books, old addresses (WorkSlug) count as taken.
 */
export async function freeSlug(db: PrismaClient | Tx, table: 'Work' | 'Contributor' | 'Publisher', base: string) {
  const slugs =
    table === 'Work'
      ? sql`(SELECT slug FROM "Work" UNION ALL SELECT slug FROM "WorkSlug")`
      : sql`(SELECT slug FROM ${Prisma.raw(`"${table}"`)})`;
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

const editionInclude = { publisher: { select: { id: true, name: true } } } as const;
type EditionRow = Prisma.EditionGetPayload<{ include: typeof editionInclude }>;

function toAdminEdition(e: EditionRow): AdminEdition {
  return {
    id: e.id,
    titleAsPrinted: e.titleAsPrinted,
    titleAsPrintedUr: e.titleAsPrintedUr,
    languageCode: e.languageCode,
    format: e.format,
    publisher: e.publisher,
    isbn13: e.isbn13,
    editionStatement: e.editionStatement,
    publishedOn: fromDate(e.publishedOn),
    pages: e.pages,
    widthMm: e.widthMm,
    heightMm: e.heightMm,
    weightGrams: e.weightGrams,
    coverPath: e.coverPath,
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
  const { contributors, categories, ...fields } = patch;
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
    await tx.work.update({ where: { id }, data: fields });
    await replaceLinks(tx, id, { contributors, categories });
  });
  return (await getAdminWork(db, id))!;
}

/** Checks a publisher and an ISBN before an edition is written. `self`: the edition being edited, if any. */
async function checkEditionReferences(
  db: PrismaClient,
  { publisherId, isbn13 }: { publisherId?: string | null; isbn13?: string | null },
  self?: string,
) {
  if (publisherId && !(await db.publisher.findUnique({ where: { id: publisherId }, select: { id: true } }))) {
    throw invalid('publisherId', 'This publisher does not exist');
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
  const [total, works] = await Promise.all([
    db.work.count({ where }),
    db.work.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
      include: {
        contributors: { where: { role: 'AUTHOR' }, orderBy: { position: 'asc' }, include: { contributor: true } },
        editions: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] },
      },
    }),
  ]);
  return {
    items: works.map((w) => ({
      id: w.id,
      slug: w.slug,
      title: w.title,
      titleUr: w.titleUr,
      isActive: w.isActive,
      authors: w.contributors.map((c) => ({ id: c.contributor.id, name: c.contributor.name })),
      editions: w.editions.map((e) => ({
        id: e.id,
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
  const s = searchTerm(q);
  return db.$queryRaw<{ id: string; slug: string; name: string; nameUr: string | null }[]>`
    SELECT id, slug, name, "nameUr" FROM "Publisher"
    WHERE name ILIKE ${s.contains} OR app.urdu_fold("nameUr") ILIKE ${s.contains}
    ORDER BY name LIMIT 20`;
}

export async function createPublisher(db: PrismaClient, input: { name: string; nameUr?: string | null }) {
  const slug = await freeSlug(db, 'Publisher', slugify(input.name) || 'publisher');
  return db.publisher.create({
    data: { slug, name: input.name, nameUr: input.nameUr ?? null },
    select: { id: true, slug: true, name: true, nameUr: true },
  });
}

/** Every category, hidden ones included, depth-first: siblings by sort order, then name. */
export async function allCategories(db: PrismaClient) {
  const all = await db.category.findMany({
    select: {
      id: true,
      parentId: true,
      path: true,
      name: true,
      nameUr: true,
      depth: true,
      isActive: true,
      sortOrder: true,
    },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  });
  const children = new Map<string | null, typeof all>();
  for (const c of all) children.set(c.parentId, [...(children.get(c.parentId) ?? []), c]);
  const ordered: typeof all = [];
  const walk = (parentId: string | null) => {
    for (const c of children.get(parentId) ?? []) {
      ordered.push(c);
      walk(c.id);
    }
  };
  walk(null);
  return ordered.map(({ sortOrder: _, ...c }) => c);
}
