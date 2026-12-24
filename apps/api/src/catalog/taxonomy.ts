import { Prisma, type PrismaClient } from '@rp/db';
import { searchTerm, slugify } from '@rp/shared';
import { MAX_CATEGORY_LEVELS } from '@rp/shared/catalog';
import type {
  AdminCategory,
  AdminContributor,
  AdminDirectory,
  AdminPublisher,
  CategoryInput,
  CategoryPatch,
  ContributorPatch,
  DirectoryQuery,
  PeopleQuery,
  PublisherPatch,
} from '@rp/shared/catalog-admin';
import { ApiProblem } from '../errors';
import { conflict, invalid, notFound, publisherMatch } from './admin';
import { contributorMatch, contributorScore } from './search';

const { sql } = Prisma;
type Tx = Prisma.TransactionClient;

// Staff's care of the catalog's categories, people and publishers: list, edit, and delete what nothing uses. Web
// addresses that change keep working: a category's old paths (CategoryPath) and a person's old slugs
// (ContributorSlug) answer with the new address. Publishers have no page of their own, so their old slugs are not
// kept.

const PAGE_SIZE = 50;

const inUse = (message: string) => new ApiProblem(409, 'IN_USE', message);

/** A save whose slug another took between the check and the write (two staff at once): the same 409 as the check. */
async function slugSave<T>(save: Promise<T>, message: string): Promise<T> {
  try {
    return await save;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
      throw conflict('slug', message);
    throw error;
  }
}
/**
 * A delete that something started using between the check and the delete (a colleague saving a book into the
 * category, say): the database refuses it (P2003), and staff get the same 409 as the check gives.
 */
async function deleteUnused<T>(remove: Promise<T>, what: string): Promise<T> {
  try {
    return await remove;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
      throw inUse(`${what} is in use now. Reload to see where.`);
    }
    throw error;
  }
}

/** `1 book`, `3 books`. */
const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;

// ─── Categories ──────────────────────────────────────────────────────────────

const CATEGORY_FIELDS = {
  id: true,
  parentId: true,
  path: true,
  slug: true,
  name: true,
  nameUr: true,
  depth: true,
  isActive: true,
  sortOrder: true,
  _count: { select: { works: true } },
} as const;

/** Every category, hidden ones included, depth first: siblings by sort order, then name. */
export async function adminCategories(db: PrismaClient | Tx): Promise<AdminCategory[]> {
  const [all, totals] = await Promise.all([
    db.category.findMany({
      select: CATEGORY_FIELDS,
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    }),
    // Each book once in a category and everything below it (paths are slugs: no LIKE wildcards in them).
    db.$queryRaw<{ id: string; n: number }[]>`
      SELECT c.id, count(DISTINCT wc."workId")::int AS n
      FROM "Category" c
        JOIN "Category" d ON d.path = c.path OR d.path LIKE c.path || '/%'
        JOIN "WorkCategory" wc ON wc."categoryId" = d.id
      GROUP BY c.id`,
  ]);
  const total = new Map(totals.map((t) => [t.id, t.n]));
  const children = new Map<string | null, typeof all>();
  for (const c of all) children.set(c.parentId, [...(children.get(c.parentId) ?? []), c]);
  const ordered: AdminCategory[] = [];
  const walk = (parentId: string | null) => {
    for (const { _count, ...c } of children.get(parentId) ?? []) {
      ordered.push({ ...c, workCount: _count.works, totalCount: total.get(c.id) ?? 0 });
      walk(c.id);
    }
  };
  walk(null);
  return ordered;
}

/** One change to the tree at a time, so two staff can't both claim an address or move categories into each other. */
async function treeChange<T>(db: PrismaClient, change: (tx: Tx) => Promise<T>): Promise<T> {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('category-tree'))`;
    return change(tx);
  });
}

async function parentFor(tx: Tx, parentId: string | null) {
  if (!parentId) return null;
  const parent = await tx.category.findUnique({
    where: { id: parentId },
    select: { id: true, path: true, depth: true, name: true },
  });
  if (!parent) throw invalid('parentId', 'This parent category no longer exists. Reload and choose again.');
  return parent;
}

/** A category at `depth` (0 at the top), with categories `below` levels under it, fits in the levels the store serves. */
function checkDepth(depth: number, below = 0) {
  if (depth + below >= MAX_CATEGORY_LEVELS) {
    throw invalid('parentId', `Categories go at most ${MAX_CATEGORY_LEVELS} levels deep`);
  }
}

/** No category but `exceptId` has `path` (a path a category left behind is free: it can be taken over). */
async function checkAddressFree(tx: Tx, path: string, parentName: string | null, exceptId?: string) {
  const owner = await tx.category.findUnique({ where: { path }, select: { id: true } });
  if (owner && owner.id !== exceptId) {
    throw conflict(
      'slug',
      parentName ? `${parentName} already has a category at this address` : 'A top-level category has this address',
    );
  }
}

/**
 * An address part for a new category from its name, free under its parent: `poetry`, else `poetry-2`… A name with no
 * Latin letters (Urdu only) gives `category`, `category-2`…
 */
async function freeCategorySlug(tx: Tx, parentPath: string | null, name: string) {
  const base = slugify(name) || 'category';
  const prefix = parentPath ? `${parentPath}/` : '';
  const taken = new Set(
    (
      await tx.category.findMany({
        where: { path: { startsWith: `${prefix}${base}` } },
        select: { path: true },
      })
    ).map((c) => c.path.slice(prefix.length)),
  );
  for (let n = 1; ; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    if (!taken.has(slug)) return slug;
  }
}

async function categoryById(tx: Tx, id: string): Promise<AdminCategory> {
  const found = await tx.category.findUnique({ where: { id }, select: CATEGORY_FIELDS });
  if (!found) throw notFound('Category');
  const { _count, ...c } = found;
  const [total] = await tx.$queryRaw<{ n: number }[]>`
    SELECT count(DISTINCT wc."workId")::int AS n FROM "WorkCategory" wc JOIN "Category" d ON d.id = wc."categoryId"
    WHERE d.path = ${c.path} OR d.path LIKE ${`${c.path}/%`}`;
  return { ...c, workCount: _count.works, totalCount: total?.n ?? 0 };
}

export const createCategory = (db: PrismaClient, input: CategoryInput): Promise<AdminCategory> =>
  treeChange(db, async (tx) => {
    const parent = await parentFor(tx, input.parentId);
    checkDepth(parent ? parent.depth + 1 : 0);
    const slug = input.slug || (await freeCategorySlug(tx, parent?.path ?? null, input.name));
    const path = parent ? `${parent.path}/${slug}` : slug;
    await checkAddressFree(tx, path, parent?.name ?? null);
    // An address a category left behind: the new one takes it over, and the redirect ends.
    await tx.categoryPath.deleteMany({ where: { path } });
    const { id } = await tx.category.create({
      data: {
        parentId: parent?.id ?? null,
        slug,
        path,
        depth: parent ? parent.depth + 1 : 0,
        name: input.name,
        nameUr: input.nameUr ?? null,
        sortOrder: input.sortOrder,
        isActive: input.isActive,
      },
      select: { id: true },
    });
    return categoryById(tx, id);
  });

/**
 * Saves a category. A new parent or slug moves it, with everything under it, in one statement; each old path is kept
 * so its page redirects. A category can't move under itself or anything inside it.
 */
export const updateCategory = (db: PrismaClient, id: string, input: CategoryPatch): Promise<AdminCategory> =>
  treeChange(db, async (tx) => {
    const current = await tx.category.findUnique({ where: { id }, select: { path: true, slug: true, depth: true } });
    if (!current) throw notFound('Category');
    const parent = await parentFor(tx, input.parentId);
    if (parent && (parent.id === id || parent.path.startsWith(`${current.path}/`))) {
      throw invalid('parentId', 'A category can’t go under itself or a category inside it');
    }
    const slug = input.slug || current.slug;
    const path = parent ? `${parent.path}/${slug}` : slug;
    if (path !== current.path) {
      await checkAddressFree(tx, path, parent?.name ?? null, id);
      const subtree = await tx.category.findMany({
        where: { OR: [{ path: current.path }, { path: { startsWith: `${current.path}/` } }] },
        select: { id: true, path: true, depth: true },
      });
      checkDepth(parent ? parent.depth + 1 : 0, Math.max(...subtree.map((c) => c.depth)) - current.depth);
      // The addresses the subtree takes stop redirecting (they are its own now), and those it leaves start to: one row
      // per address, whatever was recorded there before.
      const newPaths = subtree.map((c) => path + c.path.slice(current.path.length));
      await tx.categoryPath.deleteMany({ where: { path: { in: [...newPaths, ...subtree.map((c) => c.path)] } } });
      await tx.categoryPath.createMany({ data: subtree.map((c) => ({ path: c.path, categoryId: c.id })) });
      const depthChange = (parent ? parent.depth + 1 : 0) - current.depth;
      await tx.$executeRaw`
        UPDATE "Category"
        SET path = ${path} || substr(path, ${current.path.length + 1}),
          depth = depth + ${depthChange},
          -- In the same statement: a category has a parent exactly when its depth isn't 0 (a check constraint).
          "parentId" = CASE WHEN id = ${id}::uuid THEN ${parent?.id ?? null}::uuid ELSE "parentId" END
        WHERE path = ${current.path} OR starts_with(path, ${`${current.path}/`})`;
    }
    await tx.category.update({
      where: { id },
      data: {
        parentId: parent?.id ?? null,
        slug,
        name: input.name,
        nameUr: input.nameUr ?? null,
        sortOrder: input.sortOrder,
        isActive: input.isActive,
      },
    });
    return categoryById(tx, id);
  });

const removeCategory = (db: PrismaClient, id: string) =>
  treeChange(db, async (tx) => {
    const category = await tx.category.findUnique({
      where: { id },
      select: { name: true, _count: { select: { children: true, works: true } } },
    });
    if (!category) throw notFound('Category');
    if (category._count.children) {
      throw inUse(`${category.name} has categories under it. Move or delete them first.`);
    }
    const books = category._count.works;
    if (books) {
      throw inUse(
        `${category.name} has ${count(books, 'book')} in it. Move ${books === 1 ? 'it' : 'them'} to another category first.`,
      );
    }
    await tx.category.delete({ where: { id } });
  });

// ─── People ──────────────────────────────────────────────────────────────────

/** Books crediting the person (`c`), on the book or one of its editions, in any role. */
const creditedWorks = sql`(SELECT count(*) FROM (
    SELECT wc."workId" FROM "WorkContributor" wc WHERE wc."contributorId" = c.id
    UNION SELECT e."workId" FROM "EditionContributor" ec JOIN "Edition" e ON e.id = ec."editionId"
    WHERE ec."contributorId" = c.id) AS credited)::int`;

const PERSON_COLUMNS = sql`c.id, c.slug, c.name, c."nameUr", c.bio, c.tagline, c."photoPath", c.aliases,
  ${creditedWorks} AS "workCount"`;

/**
 * Everyone, alphabetically, or those matching `q` by any of their names (as the store's search), closest first; or
 * only those whose page has no photo, or no bio, yet.
 */
export async function listContributors(db: PrismaClient, q: PeopleQuery): Promise<AdminDirectory<AdminContributor>> {
  const s = q.q ? searchTerm(q.q) : null;
  const conditions = [
    ...(s ? [contributorMatch(s)] : []),
    ...(q.missing === 'photo' ? [sql`c."photoPath" IS NULL`] : []),
    ...(q.missing === 'bio' ? [sql`c.bio IS NULL`] : []),
  ];
  const where = conditions.length ? sql`WHERE ${Prisma.join(conditions, ' AND ')}` : sql``;
  // The slug last: people with the same name keep one order, so no one is on two pages or none.
  const order = s ? sql`${contributorScore(s)} DESC, c.name, c.slug` : sql`c.name, c.slug`;
  const offset = (q.page - 1) * PAGE_SIZE;
  const [items, [total]] = await Promise.all([
    db.$queryRaw<AdminContributor[]>`
      SELECT ${PERSON_COLUMNS} FROM "Contributor" c ${where} ORDER BY ${order} LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
    db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM "Contributor" c ${where}`,
  ]);
  const n = total?.n ?? 0;
  return { items, total: n, page: q.page, pageCount: Math.ceil(n / PAGE_SIZE) };
}

export async function getContributorForStaff(db: PrismaClient | Tx, id: string): Promise<AdminContributor | null> {
  const [person] = await db.$queryRaw<AdminContributor[]>`
    SELECT ${PERSON_COLUMNS} FROM "Contributor" c WHERE c.id = ${id}::uuid`;
  return person ?? null;
}

async function saveContributor(db: PrismaClient, id: string, patch: ContributorPatch): Promise<AdminContributor> {
  return db.$transaction(async (tx) => {
    // One rename at a time: two crossing (a to b while another becomes a) could leave a slug that is both someone's
    // current address and another's old one.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('contributor-slugs'))`;
    const current = await tx.contributor.findUnique({ where: { id }, select: { slug: true } });
    if (!current) throw notFound('Person');
    const slug = patch.slug || current.slug;
    if (slug !== current.slug) {
      const [owner, old] = await Promise.all([
        tx.contributor.findUnique({ where: { slug }, select: { id: true } }),
        tx.contributorSlug.findUnique({ where: { slug }, select: { contributorId: true } }),
      ]);
      if (owner || (old && old.contributorId !== id)) {
        throw conflict('slug', PERSON_SLUG_TAKEN);
      }
      await tx.contributorSlug.deleteMany({ where: { slug } });
      await tx.contributorSlug.create({ data: { slug: current.slug, contributorId: id } });
    }
    await tx.contributor.update({
      where: { id },
      data: {
        slug,
        name: patch.name,
        nameUr: patch.nameUr ?? null,
        bio: patch.bio ?? null,
        tagline: patch.tagline ?? null,
        aliases: patch.aliases,
      },
    });
    return (await getContributorForStaff(tx, id))!;
  });
}

const PERSON_SLUG_TAKEN = 'Another person has, or had, this address';

/** Saves a person. A new slug moves their page, and the old one redirects; an old slug of theirs can be taken back. */
export const updateContributor = (db: PrismaClient, id: string, patch: ContributorPatch) =>
  slugSave(saveContributor(db, id, patch), PERSON_SLUG_TAKEN);

async function removeContributor(db: PrismaClient, id: string) {
  await db.$transaction(async (tx) => {
    const person = await getContributorForStaff(tx, id);
    if (!person) throw notFound('Person');
    if (person.workCount) {
      const it = person.workCount === 1 ? 'it' : 'them';
      throw inUse(`${person.name} is credited on ${count(person.workCount, 'book')}. Take them off ${it} first.`);
    }
    await tx.contributor.delete({ where: { id } });
  });
}

/** The current slug of a person who was at `slug`, or null. */
export async function movedContributor(db: PrismaClient, slug: string): Promise<string | null> {
  const old = await db.contributorSlug.findUnique({
    where: { slug },
    select: { contributor: { select: { slug: true } } },
  });
  return old?.contributor.slug ?? null;
}

// ─── Publishers ──────────────────────────────────────────────────────────────

const PUBLISHER_COLUMNS = sql`p.id, p.slug, p.name, p."nameUr",
  (SELECT count(*) FROM "Edition" e WHERE e."publisherId" = p.id)::int AS "editionCount"`;

/** Every publisher, alphabetically, or those whose name (or folded Urdu name) contains `q`. */
export async function listPublishers(db: PrismaClient, q: DirectoryQuery): Promise<AdminDirectory<AdminPublisher>> {
  const s = q.q ? searchTerm(q.q) : null;
  const where = s ? sql`WHERE ${publisherMatch(s)}` : sql``;
  const offset = (q.page - 1) * PAGE_SIZE;
  const [items, [total]] = await Promise.all([
    db.$queryRaw<AdminPublisher[]>`
      SELECT ${PUBLISHER_COLUMNS} FROM "Publisher" p ${where} ORDER BY p.name, p.slug LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
    db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM "Publisher" p ${where}`,
  ]);
  const n = total?.n ?? 0;
  return { items, total: n, page: q.page, pageCount: Math.ceil(n / PAGE_SIZE) };
}

export async function getPublisherForStaff(db: PrismaClient | Tx, id: string): Promise<AdminPublisher | null> {
  const [publisher] = await db.$queryRaw<AdminPublisher[]>`
    SELECT ${PUBLISHER_COLUMNS} FROM "Publisher" p WHERE p.id = ${id}::uuid`;
  return publisher ?? null;
}

async function savePublisher(db: PrismaClient, id: string, patch: PublisherPatch): Promise<AdminPublisher> {
  return db.$transaction(async (tx) => {
    const current = await tx.publisher.findUnique({ where: { id }, select: { slug: true } });
    if (!current) throw notFound('Publisher');
    const slug = patch.slug || current.slug;
    if (slug !== current.slug && (await tx.publisher.count({ where: { slug } }))) {
      throw conflict('slug', PUBLISHER_SLUG_TAKEN);
    }
    await tx.publisher.update({ where: { id }, data: { slug, name: patch.name, nameUr: patch.nameUr ?? null } });
    return (await getPublisherForStaff(tx, id))!;
  });
}

const PUBLISHER_SLUG_TAKEN = 'Another publisher has this address';

export const updatePublisher = (db: PrismaClient, id: string, patch: PublisherPatch) =>
  slugSave(savePublisher(db, id, patch), PUBLISHER_SLUG_TAKEN);

async function removePublisher(db: PrismaClient, id: string) {
  await db.$transaction(async (tx) => {
    const publisher = await getPublisherForStaff(tx, id);
    if (!publisher) throw notFound('Publisher');
    if (publisher.editionCount) {
      const it = publisher.editionCount === 1 ? 'it' : 'them';
      throw inUse(
        `${publisher.name} publishes ${count(publisher.editionCount, 'edition')}. Choose another publisher for ${it} first.`,
      );
    }
    await tx.publisher.delete({ where: { id } });
  });
}

/** Deletes a category nothing is in: no categories under it, no books listed in it. */
export const deleteCategory = (db: PrismaClient, id: string) => deleteUnused(removeCategory(db, id), 'This category');

/** Deletes a person no book or edition credits. */
export const deleteContributor = (db: PrismaClient, id: string) =>
  deleteUnused(removeContributor(db, id), 'This person');

/** Deletes a publisher no edition names. */
export const deletePublisher = (db: PrismaClient, id: string) =>
  deleteUnused(removePublisher(db, id), 'This publisher');
