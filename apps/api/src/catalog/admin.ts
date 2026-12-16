import type { Prisma, PrismaClient } from '@rp/db';
import { normalizeIsbn, slugify } from '@rp/shared';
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
} from '@rp/shared/catalog-admin';
import { ApiProblem } from '../errors';

// The admin catalog: staff create and edit books (works) and their editions. Nothing is deleted: a book or edition is
// hidden instead (orders keep pointing at editions). Every rule the database enforces is checked here first, so staff
// get an answer naming the field rather than a database error.

const conflict = (field: string, message: string) =>
  new ApiProblem(409, 'CONFLICT', message, [{ path: `body.${field}`, message }]);
const invalid = (field: string, message: string) =>
  new ApiProblem(400, 'VALIDATION_FAILED', 'Some fields are invalid.', [{ path: `body.${field}`, message }]);
const notFound = (what: string) => new ApiProblem(404, 'NOT_FOUND', `${what} not found`);

/** YYYY-MM-DD to a date-only value, and back. */
const toDate = (day: string | null | undefined) => (day == null ? day : new Date(`${day}T00:00:00Z`));
const fromDate = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null);

/** `base`, or `base-2`, `base-3`… whichever is free. `taken` lists the slugs starting with `base`. */
async function freeSlug(base: string, taken: (prefix: string) => Promise<{ slug: string }[]>) {
  const used = new Set((await taken(base)).map((r) => r.slug));
  if (!used.has(base)) return base;
  for (let n = 2; ; n++) if (!used.has(`${base}-${n}`)) return `${base}-${n}`;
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

type Tx = Prisma.TransactionClient;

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
  await checkReferences(db, input);
  let slug = input.slug;
  if (slug) {
    if (await db.work.findUnique({ where: { slug } })) throw conflict('slug', 'Another book has this web address');
  } else {
    slug = await freeSlug(slugify(input.title) || 'book', (prefix) =>
      db.work.findMany({ where: { slug: { startsWith: prefix } }, select: { slug: true } }),
    );
  }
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
  if (!(await db.work.findUnique({ where: { id }, select: { id: true } }))) throw notFound('Book');
  await checkReferences(db, patch);
  if (patch.slug) {
    const owner = await db.work.findUnique({ where: { slug: patch.slug }, select: { id: true } });
    if (owner && owner.id !== id) throw conflict('slug', 'Another book has this web address');
  }
  const { contributors, categories, ...fields } = patch;
  await db.$transaction(async (tx) => {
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
  if (!(await db.work.findUnique({ where: { id: workId }, select: { id: true } }))) throw notFound('Book');
  await checkEditionReferences(db, input);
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
  const current = await db.edition.findUnique({ where: { id } });
  if (!current) throw notFound('Edition');
  const problem = saleProblem({
    pricePaisa: patch.pricePaisa ?? current.pricePaisa,
    salePricePaisa: patch.salePricePaisa !== undefined ? patch.salePricePaisa : current.salePricePaisa,
  });
  if (problem) throw invalid('salePricePaisa', problem);
  await checkEditionReferences(db, patch, id);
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

/** Staff's book list: every book, hidden ones included, newest first; search by title, author or ISBN. */
export async function listAdminWorks(db: PrismaClient, q: AdminWorksQuery): Promise<AdminWorkList> {
  const stockedActive = { isActive: true, supply: 'STOCKED' as const };
  const isbn = q.q ? normalizeIsbn(q.q) : null;
  const where: Prisma.WorkWhereInput = {
    ...(q.status === 'active' ? { isActive: true } : q.status === 'hidden' ? { isActive: false } : {}),
    ...(q.stock === 'out' ? { editions: { some: { ...stockedActive, stockQty: 0 } } } : {}),
    ...(q.stock === 'low' ? { editions: { some: { ...stockedActive, stockQty: { gte: 1, lte: 5 } } } } : {}),
    ...(q.q
      ? {
          OR: [
            { title: { contains: q.q, mode: 'insensitive' } },
            { titleUr: { contains: q.q } },
            { contributors: { some: { contributor: { name: { contains: q.q, mode: 'insensitive' } } } } },
            ...(isbn ? [{ editions: { some: { isbn13: isbn } } }] : []),
          ],
        }
      : {}),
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

/** A LIKE pattern matching `text` anywhere, with its own % and _ taken literally. */
const contains = (text: string) => `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** People whose name, Urdu name or other spelling contains `q`, for the editor's picker. */
export async function findContributors(db: PrismaClient, q: string) {
  const pattern = contains(q);
  return db.$queryRaw<{ id: string; slug: string; name: string; nameUr: string | null }[]>`
    SELECT id, slug, name, "nameUr" FROM "Contributor"
    WHERE name ILIKE ${pattern} OR "nameUr" ILIKE ${pattern}
      OR EXISTS (SELECT 1 FROM unnest(aliases) AS alias WHERE alias ILIKE ${pattern})
    ORDER BY name LIMIT 20`;
}

export async function createContributor(
  db: PrismaClient,
  input: { name: string; nameUr?: string | null; aliases?: string[] },
) {
  const slug = await freeSlug(slugify(input.name) || 'person', (prefix) =>
    db.contributor.findMany({ where: { slug: { startsWith: prefix } }, select: { slug: true } }),
  );
  return db.contributor.create({
    data: { slug, name: input.name, nameUr: input.nameUr ?? null, aliases: input.aliases ?? [] },
    select: { id: true, slug: true, name: true, nameUr: true },
  });
}

export const findPublishers = (db: PrismaClient, q: string) =>
  db.publisher.findMany({
    where: { OR: [{ name: { contains: q, mode: 'insensitive' } }, { nameUr: { contains: q } }] },
    orderBy: { name: 'asc' },
    take: 20,
    select: { id: true, slug: true, name: true, nameUr: true },
  });

export async function createPublisher(db: PrismaClient, input: { name: string; nameUr?: string | null }) {
  const slug = await freeSlug(slugify(input.name) || 'publisher', (prefix) =>
    db.publisher.findMany({ where: { slug: { startsWith: prefix } }, select: { slug: true } }),
  );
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
