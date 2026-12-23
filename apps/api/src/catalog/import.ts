import { Prisma, type PrismaClient } from '@rp/db';
import { formatPKR, slugify } from '@rp/shared';
import { saleProblem } from '@rp/shared/catalog-admin';
import type { BookFormat } from '@rp/shared/catalog';
import {
  readImport,
  type ImportAction,
  type ImportReport,
  type ImportResultRow,
  type ImportRow,
} from '@rp/shared/catalog-import';
import { ApiProblem } from '../errors';
import { freeSlug } from './admin';

// Planning a catalog import (pure: rows from readImport, plus what the catalog already has), so every rule is tested
// without a database. Saving the plan is applyImport, below.

/** Titles, names, publishers and suppliers compare without case or extra spaces. */
export const key = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

export interface ExistingEdition {
  id: string;
  workId: string;
  isbn: string | null;
  format: BookFormat;
  languageCode: string;
  /** key() of the publisher's name. */
  publisher: string | null;
  /** The supplier's name as stored (staff only); null for none yet. */
  supplier: string | null;
  pricePaisa: number;
  salePricePaisa: number | null;
  stockQty: number;
  isActive: boolean;
}

/** What the catalog has that the file's rows may refer to (loadSnapshot). Names and titles are key()s. */
export interface Snapshot {
  editionsByIsbn: Map<string, ExistingEdition>;
  /** `title` is key()ed for matching; `name` is the title as stored, for messages; `authors` are contributor ids. */
  works: {
    id: string;
    title: string;
    name: string;
    authors: string[];
    isActive: boolean;
    editions: ExistingEdition[];
  }[];
  /** key() of a name or other spelling → id. */
  contributors: Map<string, string>;
  publishers: Map<string, string>;
  /** key() of a supplier's name → id. */
  suppliers: Map<string, string>;
  /** Category path → id. */
  categories: Map<string, string>;
}

export interface NewEdition {
  isbn13: string | null;
  titleAsPrinted: string;
  titleAsPrintedUr: string | null;
  languageCode: string;
  format: BookFormat;
  publisher: string | null;
  /** As written in the file: a new edition always names one. */
  supplier: string;
  pricePaisa: number;
  salePricePaisa: number | null;
  stockQty: number;
}

export interface Plan {
  rows: ImportResultRow[];
  counts: Record<ImportAction, number>;
  updates: {
    editionId: string;
    /** `supplier`: a name as written in the file. */
    data: { pricePaisa?: number; salePricePaisa?: number | null; stockQty?: number; supplier?: string };
  }[];
  books: {
    line: number;
    work: {
      title: string;
      titleUr: string | null;
      originalLanguage: string;
      authors: string[];
      categoryId: string | null;
    };
    edition: NewEdition;
  }[];
  /** `newBook` is an index into `books`. */
  editions: { line: number; work: { id: string } | { newBook: number }; edition: NewEdition; isDefault: boolean }[];
  /** As first written in the file. */
  newContributors: string[];
  newPublishers: string[];
  newSuppliers: string[];
}

type Slot = { format: BookFormat; languageCode: string; publisher: string | null };
const sameSlot = (a: Slot, b: Slot) =>
  a.format === b.format && a.languageCode === b.languageCode && (a.publisher ?? '') === (b.publisher ?? '');
/** Why an update won't show on the store, when it won't. */
const hiddenNote = (e: ExistingEdition, work: { isActive: boolean } | undefined) =>
  !e.isActive
    ? ['This edition is hidden from the store']
    : work && !work.isActive
      ? ['This book is hidden from the store']
      : [];
const money = (paisa: number | null) => (paisa == null ? 'none' : formatPKR(paisa));

/** What changes when a row meets an edition it names: only the cells that are filled and differ. */
function update(row: ImportRow, e: ExistingEdition) {
  const data: Plan['updates'][number]['data'] = {};
  const messages: string[] = [];
  if (row.pricePaisa != null && row.pricePaisa !== e.pricePaisa) {
    data.pricePaisa = row.pricePaisa;
    messages.push(`Price ${money(e.pricePaisa)} → ${money(row.pricePaisa)}`);
  }
  if (row.salePricePaisa !== undefined && row.salePricePaisa !== e.salePricePaisa) {
    data.salePricePaisa = row.salePricePaisa;
    messages.push(`Sale price ${money(e.salePricePaisa)} → ${money(row.salePricePaisa)}`);
  }
  if (row.stockQty != null && row.stockQty !== e.stockQty) {
    data.stockQty = row.stockQty;
    messages.push(`Stock ${e.stockQty} → ${row.stockQty}`);
  }
  if (row.supplier && (!e.supplier || key(row.supplier) !== key(e.supplier))) {
    data.supplier = row.supplier;
    messages.push(`Supplier ${e.supplier ?? 'none'} → ${row.supplier}`);
  }
  const price = data.pricePaisa ?? e.pricePaisa;
  const sale = data.salePricePaisa !== undefined ? data.salePricePaisa : e.salePricePaisa;
  if (saleProblem({ pricePaisa: price, salePricePaisa: sale })) {
    return {
      error: `Sale price ${money(sale)} must be below the price ${money(price)}: change both, or 0 to end the sale`,
    };
  }
  return { data, messages };
}

/**
 * What importing these rows would do. An ISBN the catalog has updates that edition (price, sale price, stock, supplier;
 * other cells are left alone). Otherwise the row is an edition of the book with the same title and author (one already in
 * the catalog, or one earlier in the file), matched without an ISBN by format, language and publisher; or a new book.
 */
export function planImport(rows: ImportRow[], snapshot: Snapshot): Plan {
  const plan: Plan = {
    rows: [],
    counts: { book: 0, edition: 0, update: 0, unchanged: 0, error: 0 },
    updates: [],
    books: [],
    editions: [],
    newContributors: [],
    newPublishers: [],
    newSuppliers: [],
  };
  const knownPeople = new Set(snapshot.contributors.keys());
  const knownPublishers = new Set(snapshot.publishers.keys());
  const knownSuppliers = new Set(snapshot.suppliers.keys());
  /** A supplier the catalog doesn't have yet is made once, however many rows name it. */
  const newSupplier = (name: string | null | undefined) => {
    if (!name || knownSuppliers.has(key(name))) return [];
    knownSuppliers.add(key(name));
    plan.newSuppliers.push(name);
    return [`New supplier: ${name}`];
  };
  // Editions this file adds, per book (an existing book's id, or `new:<index>`), to catch the same one twice.
  const added = new Map<string, (Slot & { line: number })[]>();
  // Existing editions a row already updates (or leaves unchanged), with that row's line.
  const touched = new Map<string, number>();
  // New books by title key, with their authors' keys: found without walking every earlier book.
  const fileBooks = new Map<string, { index: number; authors: string[] }[]>();
  const worksById = new Map(snapshot.works.map((w) => [w.id, w]));
  const worksByTitle = new Map<string, Snapshot['works']>();
  for (const w of snapshot.works) worksByTitle.set(w.title, [...(worksByTitle.get(w.title) ?? []), w]);

  for (const row of rows) {
    const result: ImportResultRow = { line: row.line, action: 'error', title: row.title, isbn: row.isbn, messages: [] };
    plan.rows.push(result);
    const fail = (...messages: string[]) => {
      result.action = 'error';
      result.messages = messages;
      plan.counts.error++;
    };
    const applyUpdate = (e: ExistingEdition) => {
      const earlier = touched.get(e.id);
      if (earlier) return fail(`Same edition as line ${earlier}: keep one of the two rows`);
      const u = update(row, e);
      if ('error' in u) return fail(u.error!);
      touched.set(e.id, row.line);
      result.action = Object.keys(u.data).length ? 'update' : 'unchanged';
      result.messages = [...u.messages, ...newSupplier(u.data.supplier), ...hiddenNote(e, worksById.get(e.workId))];
      plan.counts[result.action]++;
      if (result.action === 'update') plan.updates.push({ editionId: e.id, data: u.data });
    };
    if (row.errors.length) {
      fail(...row.errors);
      continue;
    }
    const known = row.isbn ? snapshot.editionsByIsbn.get(row.isbn) : undefined;
    if (known) {
      applyUpdate(known);
      continue;
    }

    // A new edition, of a known book or a new one.
    if (!row.title) {
      fail('New ISBN: add the title, so the book can be created');
      continue;
    }
    const title = key(row.title);
    // One person once, however the row spells them.
    const authorNames = row.authors
      .map((a) => a.trim())
      .filter((a, i, all) => all.findIndex((b) => key(b) === key(a)) === i);
    // People by who they are (any spelling the catalog knows maps to one contributor), not by how they're written.
    const who = (name: string) => snapshot.contributors.get(key(name)) ?? `new:${key(name)}`;
    const authors = authorNames.map(who);
    const byAuthor = (theirs: string[]) => authors.length === 0 || authors.some((a) => theirs.includes(a));
    const slot: Slot = {
      format: row.format,
      languageCode: row.languageCode,
      publisher: row.publisher && key(row.publisher),
    };

    const matches = (worksByTitle.get(title) ?? []).filter((w) => byAuthor(w.authors));
    if (matches.length > 1) {
      fail(`Several books are called ${matches[0]!.name}: add the author, or the ISBN`);
      continue;
    }
    const existing = matches[0];
    const fileMatches = existing ? [] : (fileBooks.get(title) ?? []).filter((b) => byAuthor(b.authors));
    if (fileMatches.length > 1) {
      fail(`Several books are called ${plan.books[fileMatches[0]!.index]!.work.title}: add the author, or the ISBN`);
      continue;
    }
    const fileBook = fileMatches[0]?.index ?? -1;
    const bookKey = existing ? existing.id : fileBook >= 0 ? `new:${fileBook}` : null;

    if (existing && !row.isbn) {
      const same = existing.editions.filter((e) => sameSlot(e, slot));
      if (same.length > 1) {
        fail(`Several editions of ${existing.name} match: add the ISBN`);
        continue;
      }
      if (same[0]) {
        applyUpdate(same[0]);
        continue;
      }
    }
    if (row.pricePaisa == null) {
      fail('Price: needed for a new edition');
      continue;
    }
    if (!row.supplier) {
      fail('Supplier: needed for a new edition (where the shop buys it; the publisher, if you buy from them)');
      continue;
    }
    if (saleProblem({ pricePaisa: row.pricePaisa, salePricePaisa: row.salePricePaisa ?? null })) {
      fail('Sale price: must be below the price');
      continue;
    }
    // A category is only used for a new book; for an edition of a known one it is ignored (and noted).
    const categoryId = !bookKey && row.category ? snapshot.categories.get(row.category) : null;
    if (categoryId === undefined) {
      fail(`Category: there is no category ${row.category}`);
      continue;
    }
    const twin = bookKey && !row.isbn ? added.get(bookKey)?.find((a) => sameSlot(a, slot)) : undefined;
    if (twin) {
      fail(`Same edition as line ${twin.line}: give one of them an ISBN, or change its format, language or publisher`);
      continue;
    }

    const notes: string[] = [];
    if (bookKey) {
      // An edition keeps its book's people: anyone else named is noted, never created unlinked.
      const theirs = existing ? existing.authors : fileBooks.get(title)!.find((b) => b.index === fileBook)!.authors;
      const others = authorNames.filter((name) => !theirs.includes(who(name)));
      if (others.length)
        notes.push(`Not on this book: ${others.join(', ')} (add them in the book editor if they should be)`);
    } else {
      for (const name of authorNames) {
        if (!knownPeople.has(key(name))) {
          knownPeople.add(key(name));
          plan.newContributors.push(name);
          notes.push(`New person: ${name}`);
        }
      }
    }
    if (row.publisher && !knownPublishers.has(key(row.publisher))) {
      knownPublishers.add(key(row.publisher));
      plan.newPublishers.push(row.publisher);
      notes.push(`New publisher: ${row.publisher}`);
    }
    notes.push(...newSupplier(row.supplier));
    const edition: NewEdition = {
      isbn13: row.isbn,
      titleAsPrinted: row.title,
      titleAsPrintedUr: row.titleUr,
      languageCode: row.languageCode,
      format: row.format,
      publisher: row.publisher,
      supplier: row.supplier,
      pricePaisa: row.pricePaisa,
      salePricePaisa: row.salePricePaisa ?? null,
      stockQty: row.stockQty ?? 0,
    };

    let addedTo: string;
    if (bookKey) {
      const book = plan.books[fileBook];
      const name = existing ? existing.name : `${book!.work.title} (line ${book!.line})`;
      result.action = 'edition';
      result.messages = [
        `New edition of ${name}`,
        ...notes,
        ...(existing && row.category ? ['Category ignored: the book already has its categories'] : []),
        ...(existing && !existing.isActive ? ['This book is hidden from the store'] : []),
      ];
      // A known book's first edition becomes its default; a new book's default is the one that created it.
      const isDefault = !!existing && existing.editions.length === 0 && !added.get(bookKey)?.length;
      plan.editions.push({
        line: row.line,
        work: existing ? { id: existing.id } : { newBook: fileBook },
        edition,
        isDefault,
      });
      addedTo = bookKey;
    } else {
      result.action = 'book';
      result.messages = [
        ...notes,
        ...(categoryId ? [] : ['No category: the book stays off the store until it has one']),
      ];
      plan.books.push({
        line: row.line,
        work: {
          title: row.title.trim(),
          titleUr: row.titleUr,
          originalLanguage: row.languageCode,
          authors: authorNames,
          categoryId,
        },
        edition,
      });
      const index = plan.books.length - 1;
      fileBooks.set(title, [...(fileBooks.get(title) ?? []), { index, authors }]);
      addedTo = `new:${index}`;
    }
    plan.counts[result.action]++;
    added.set(addedTo, [...(added.get(addedTo) ?? []), { ...slot, line: row.line }]);
  }
  return plan;
}

// Loading what a file refers to, and saving a plan.

/** Only what the file's rows can refer to: their ISBNs, titles, people, publishers and suppliers, and every category. */
export async function loadSnapshot(db: PrismaClient, rows: ImportRow[]): Promise<Snapshot> {
  const isbns = rows.flatMap((r) => (r.isbn ? [r.isbn] : []));
  const titles = [...new Set(rows.flatMap((r) => (r.title ? [key(r.title)] : [])))];
  const people = [...new Set(rows.flatMap((r) => r.authors.map(key)))];
  const publishers = [...new Set(rows.flatMap((r) => (r.publisher ? [key(r.publisher)] : [])))];
  const suppliers = [...new Set(rows.flatMap((r) => (r.supplier ? [key(r.supplier)] : [])))];
  const norm = (column: string) => `lower(regexp_replace(trim(${column}), '\\s+', ' ', 'g'))`;

  const [workIds, byIsbn, contributors, publisherRows, supplierRows, categories] = await Promise.all([
    titles.length
      ? db.$queryRawUnsafe<{ id: string }[]>(`SELECT id FROM "Work" WHERE ${norm('title')} = ANY($1::text[])`, titles)
      : [],
    isbns.length ? db.edition.findMany({ where: { isbn13: { in: isbns } }, select: { workId: true } }) : [],
    people.length
      ? db.$queryRawUnsafe<{ id: string; name: string; aliases: string[] }[]>(
          `SELECT id, name, aliases FROM "Contributor" WHERE ${norm('name')} = ANY($1::text[])
             OR EXISTS (SELECT 1 FROM unnest(aliases) a WHERE ${norm('a')} = ANY($1::text[]))`,
          people,
        )
      : [],
    publishers.length
      ? db.$queryRawUnsafe<{ id: string; name: string }[]>(
          `SELECT id, name FROM "Publisher" WHERE ${norm('name')} = ANY($1::text[])`,
          publishers,
        )
      : [],
    suppliers.length
      ? db.$queryRawUnsafe<{ id: string; name: string }[]>(
          `SELECT id, name FROM "Supplier" WHERE ${norm('name')} = ANY($1::text[])`,
          suppliers,
        )
      : [],
    db.category.findMany({ select: { id: true, path: true } }),
  ]);
  const works = await db.work.findMany({
    where: { id: { in: [...new Set([...workIds.map((w) => w.id), ...byIsbn.map((e) => e.workId)])] } },
    select: {
      id: true,
      title: true,
      isActive: true,
      contributors: { where: { role: 'AUTHOR' }, select: { contributorId: true } },
      editions: {
        select: {
          id: true,
          isbn13: true,
          format: true,
          languageCode: true,
          pricePaisa: true,
          salePricePaisa: true,
          stockQty: true,
          isActive: true,
          publisher: { select: { name: true } },
          supplier: { select: { name: true } },
        },
      },
    },
  });

  const snapshot: Snapshot = {
    editionsByIsbn: new Map(),
    works: [],
    contributors: new Map(),
    publishers: new Map(publisherRows.map((p) => [key(p.name), p.id])),
    suppliers: new Map(supplierRows.map((p) => [key(p.name), p.id])),
    categories: new Map(categories.map((c) => [c.path, c.id])),
  };
  for (const c of contributors) for (const name of [c.name, ...c.aliases]) snapshot.contributors.set(key(name), c.id);
  for (const w of works) {
    const editions = w.editions.map((e) => ({
      id: e.id,
      workId: w.id,
      isbn: e.isbn13,
      format: e.format,
      languageCode: e.languageCode,
      publisher: e.publisher ? key(e.publisher.name) : null,
      supplier: e.supplier?.name ?? null,
      pricePaisa: e.pricePaisa,
      salePricePaisa: e.salePricePaisa,
      stockQty: e.stockQty,
      isActive: e.isActive,
    }));
    for (const e of editions) if (e.isbn) snapshot.editionsByIsbn.set(e.isbn, e);
    snapshot.works.push({
      id: w.id,
      title: key(w.title),
      name: w.title,
      authors: w.contributors.map((c) => c.contributorId),
      isActive: w.isActive,
      editions,
    });
  }
  return snapshot;
}

/**
 * Saves a plan in one transaction: new people, publishers and suppliers, new books (with their authors, category and
 * first edition as the default), new editions, and updates. All or nothing.
 */
export async function applyImport(db: PrismaClient, plan: Plan, snapshot: Snapshot) {
  try {
    await save(db, plan, snapshot);
  } catch (error) {
    // The plan was made from the catalog as it was; another save since (an ISBN taken, an edition removed) breaks it.
    if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2002', 'P2003', 'P2025'].includes(error.code)) {
      throw new ApiProblem(
        409,
        'CATALOG_CHANGED',
        'The catalog changed while this file was being imported. Check the file again.',
      );
    }
    throw error;
  }
}

const chunks = <T>(list: T[], size: number) =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

async function save(db: PrismaClient, plan: Plan, snapshot: Snapshot) {
  await db.$transaction(
    async (tx) => {
      const people = new Map(snapshot.contributors);
      for (const name of plan.newContributors) {
        const slug = await freeSlug(tx, 'Contributor', slugify(name) || 'person');
        people.set(
          key(name),
          (await tx.contributor.create({ data: { slug, name: name.trim() }, select: { id: true } })).id,
        );
      }
      const publishers = new Map(snapshot.publishers);
      for (const name of plan.newPublishers) {
        const slug = await freeSlug(tx, 'Publisher', slugify(name) || 'publisher');
        publishers.set(
          key(name),
          (await tx.publisher.create({ data: { slug, name: name.trim() }, select: { id: true } })).id,
        );
      }
      const suppliers = new Map(snapshot.suppliers);
      for (const name of plan.newSuppliers) {
        // Named as a publisher is: the shop buys from that publisher, so the supplier is them (one per publisher).
        const publisherId = publishers.get(key(name));
        const free = publisherId && !(await tx.supplier.findUnique({ where: { publisherId }, select: { id: true } }));
        suppliers.set(
          key(name),
          (
            await tx.supplier.create({
              data: { name: name.trim(), ...(free ? { publisherId } : {}) },
              select: { id: true },
            })
          ).id,
        );
      }
      const editionData = ({ publisher, supplier, ...e }: NewEdition) => ({
        ...e,
        publisherId: publisher ? publishers.get(key(publisher))! : null,
        supplierId: suppliers.get(key(supplier))!,
      });

      const bookIds: string[] = [];
      for (const { work, edition } of plan.books) {
        const slug = await freeSlug(tx, 'Work', slugify(work.title) || 'book');
        const created = await tx.work.create({
          data: {
            slug,
            title: work.title,
            titleUr: work.titleUr,
            originalLanguage: work.originalLanguage,
            contributors: {
              // Two spellings of one person (a name and an alias) are one contributor.
              create: [...new Set(work.authors.map((name) => people.get(key(name))!))].map(
                (contributorId, position) => ({
                  contributorId,
                  role: 'AUTHOR' as const,
                  position,
                }),
              ),
            },
            ...(work.categoryId ? { categories: { create: { categoryId: work.categoryId, isPrimary: true } } } : {}),
            editions: { create: { ...editionData(edition), isDefault: true } },
          },
          select: { id: true },
        });
        bookIds.push(created.id);
      }
      // Editions and updates in batches: one statement per 500 rows rather than one per row.
      for (const part of chunks(plan.editions, 500)) {
        await tx.edition.createMany({
          data: part.map(({ work, edition, isDefault }) => ({
            ...editionData(edition),
            workId: 'id' in work ? work.id : bookIds[work.newBook]!,
            isDefault,
          })),
        });
      }
      for (const part of chunks(plan.updates, 500)) {
        const values = Prisma.join(
          part.map(
            ({ editionId, data }) =>
              Prisma.sql`(${editionId}::uuid, ${data.pricePaisa ?? null}::int, ${data.salePricePaisa !== undefined}::boolean,
                ${data.salePricePaisa ?? null}::int, ${data.stockQty ?? null}::int,
                ${data.supplier ? suppliers.get(key(data.supplier))! : null}::uuid)`,
          ),
        );
        await tx.$executeRaw`
          UPDATE "Edition" e SET
            "pricePaisa" = COALESCE(v.price, e."pricePaisa"),
            "salePricePaisa" = CASE WHEN v.set_sale THEN v.sale ELSE e."salePricePaisa" END,
            "stockQty" = COALESCE(v.stock, e."stockQty"),
            "supplierId" = COALESCE(v.supplier, e."supplierId"),
            "updatedAt" = now()
          FROM (VALUES ${values}) AS v(id, price, set_sale, sale, stock, supplier)
          WHERE e.id = v.id`;
      }
    },
    // A 2,000-row file is a few thousand statements.
    { timeout: 120_000, maxWait: 10_000 },
  );
}

/** Checks a CSV file, and with `apply` saves it, unless any row has an error. */
export async function importCatalog(db: PrismaClient, csv: string, apply: boolean): Promise<ImportReport> {
  const { rows, problems } = readImport(csv);
  const empty = { book: 0, edition: 0, update: 0, unchanged: 0, error: 0 };
  if (problems.length) return { applied: false, problems, counts: empty, rows: [] };
  const snapshot = await loadSnapshot(db, rows);
  const plan = planImport(rows, snapshot);
  const report = { applied: false, problems: [] as string[], counts: plan.counts, rows: plan.rows };
  if (!apply) return report;
  if (plan.counts.error > 0) {
    return { ...report, problems: ['Fix the rows marked as errors, then check the file again.'] };
  }
  await applyImport(db, plan, snapshot);
  return { ...report, applied: true };
}
