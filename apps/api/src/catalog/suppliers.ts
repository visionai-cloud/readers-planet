import { Prisma, type PrismaClient } from '@rp/db';
import { searchTerm, type SearchTerm } from '@rp/shared';
import type {
  AdminDirectory,
  AdminSupplier,
  AdminSupplierOption,
  DirectoryQuery,
  SupplierInput,
  SupplierPatch,
} from '@rp/shared/catalog-admin';
import { ApiProblem } from '../errors';
import { conflict, notFound } from './admin';

const { sql, empty } = Prisma;
type Tx = Prisma.TransactionClient;

// Where the shop buys each edition's copies: a publisher, an importer, a distributor. Staff only: the store's catalog
// never reads an edition's supplier, and nothing here is under a public route. A supplier can be a publisher
// (Supplier.publisherId), so buying straight from a publisher needs no second name typed.

const PAGE_SIZE = 50;
const NAME_TAKEN = 'Another supplier has this name';

const COLUMNS = sql`s.id, s.name, s."contactName", s.phone, s.email, s.city, s.address, s.notes,
  CASE WHEN p.id IS NULL THEN NULL ELSE json_build_object('id', p.id, 'name', p.name) END AS publisher,
  (SELECT count(*) FROM "Edition" e WHERE e."supplierId" = s.id)::int AS "editionCount"`;
const FROM = sql`"Supplier" s LEFT JOIN "Publisher" p ON p.id = s."publisherId"`;

/** A supplier (alias `s`) whose name, contact person or city contains the search; % and _ are taken literally. */
const supplierMatch = (s: SearchTerm) =>
  sql`(s.name ILIKE ${s.contains} OR s."contactName" ILIKE ${s.contains} OR s.city ILIKE ${s.contains})`;

/** Every supplier, alphabetically whatever the case, or those matching `q` by name, contact person or city. */
export async function listSuppliers(db: PrismaClient, q: DirectoryQuery): Promise<AdminDirectory<AdminSupplier>> {
  const where = q.q ? sql`WHERE ${supplierMatch(searchTerm(q.q))}` : empty;
  const offset = (q.page - 1) * PAGE_SIZE;
  const [items, [total]] = await Promise.all([
    db.$queryRaw<AdminSupplier[]>`
      SELECT ${COLUMNS} FROM ${FROM} ${where} ORDER BY lower(s.name), s.id LIMIT ${PAGE_SIZE} OFFSET ${offset}`,
    db.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM "Supplier" s ${where}`,
  ]);
  const n = total?.n ?? 0;
  return { items, total: n, page: q.page, pageCount: Math.ceil(n / PAGE_SIZE) };
}

export async function getSupplierForStaff(db: PrismaClient | Tx, id: string): Promise<AdminSupplier | null> {
  const [supplier] = await db.$queryRaw<AdminSupplier[]>`SELECT ${COLUMNS} FROM ${FROM} WHERE s.id = ${id}::uuid`;
  return supplier ?? null;
}

/** The edition editor's lookup: suppliers whose name contains `q`, 20 at most. */
export function findSuppliers(db: PrismaClient, q: string): Promise<AdminSupplierOption[]> {
  return db.$queryRaw<AdminSupplierOption[]>`
    SELECT s.id, s.name FROM "Supplier" s WHERE s.name ILIKE ${searchTerm(q).contains} ORDER BY lower(s.name) LIMIT 20`;
}

/** Every supplier's name, for the books list's filter. */
export function supplierOptions(db: PrismaClient): Promise<AdminSupplierOption[]> {
  return db.$queryRaw<AdminSupplierOption[]>`SELECT s.id, s.name FROM "Supplier" s ORDER BY lower(s.name) LIMIT 1000`;
}

/** Whether another supplier has this name, whatever its case. */
async function nameTaken(db: PrismaClient | Tx, name: string, self?: string): Promise<boolean> {
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT id FROM "Supplier" WHERE lower(name) = lower(${name}) ${self ? sql`AND id <> ${self}::uuid` : empty} LIMIT 1`;
  return rows.length > 0;
}

/**
 * A write that took a name another save took between the check and the write (two staff at once): the database's
 * own index (Supplier_name_lower_key) refuses it, and staff get the same 409 as the check gives.
 */
async function nameSave<T>(save: Promise<T>): Promise<T> {
  try {
    return await save;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw conflict('name', NAME_TAKEN);
    }
    throw error;
  }
}

const details = (input: SupplierInput | SupplierPatch) => ({
  name: input.name,
  contactName: input.contactName ?? null,
  phone: input.phone ?? null,
  email: input.email ?? null,
  city: input.city ?? null,
  address: input.address ?? null,
  notes: input.notes ?? null,
});

/** A new supplier, from the Suppliers page or from an edition in the book editor (a name alone). */
export async function createSupplier(db: PrismaClient, input: SupplierInput): Promise<AdminSupplier> {
  if (await nameTaken(db, input.name)) throw conflict('name', NAME_TAKEN);
  const { id } = await nameSave(db.supplier.create({ data: details(input), select: { id: true } }));
  return (await getSupplierForStaff(db, id))!;
}

/** Saves a supplier's name and details; its editions keep pointing at it. */
export async function updateSupplier(db: PrismaClient, id: string, patch: SupplierPatch): Promise<AdminSupplier> {
  if (!(await db.supplier.findUnique({ where: { id }, select: { id: true } }))) throw notFound('Supplier');
  if (await nameTaken(db, patch.name, id)) throw conflict('name', NAME_TAKEN);
  await nameSave(db.supplier.update({ where: { id }, data: details(patch) }));
  return (await getSupplierForStaff(db, id))!;
}

/** Deletes a supplier no edition names. */
export async function deleteSupplier(db: PrismaClient, id: string): Promise<void> {
  const supplier = await getSupplierForStaff(db, id);
  if (!supplier) throw notFound('Supplier');
  const n = supplier.editionCount;
  if (n) {
    throw new ApiProblem(
      409,
      'IN_USE',
      `${supplier.name} supplies ${n} edition${n === 1 ? '' : 's'}. Choose another supplier for ${n === 1 ? 'it' : 'them'} first.`,
    );
  }
  try {
    await db.supplier.delete({ where: { id } });
  } catch (error) {
    // An edition took this supplier between the check and the delete.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
      throw new ApiProblem(409, 'IN_USE', 'This supplier is in use now. Reload to see where.');
    }
    throw error;
  }
}

/**
 * The supplier that is this publisher, for "the publisher is the supplier": theirs if they have one; else a supplier
 * of the same name not yet tied to a publisher, now tied to this one; else a new supplier by their name.
 */
export async function supplierForPublisher(db: PrismaClient, publisherId: string): Promise<AdminSupplierOption> {
  const linked = () => db.supplier.findUnique({ where: { publisherId }, select: { id: true, name: true } });
  const existing = await linked();
  if (existing) return existing;
  const publisher = await db.publisher.findUnique({ where: { id: publisherId }, select: { name: true } });
  if (!publisher) throw notFound('Publisher');
  try {
    const [namesake] = await db.$queryRaw<{ id: string; publisherId: string | null }[]>`
      SELECT id, "publisherId" FROM "Supplier" WHERE lower(name) = lower(${publisher.name}) LIMIT 1`;
    if (namesake?.publisherId)
      throw conflict('publisherId', `${publisher.name} is already a supplier, for another publisher`);
    const saved = namesake
      ? await db.supplier.update({
          where: { id: namesake.id },
          data: { publisherId },
          select: { id: true, name: true },
        })
      : await db.supplier.create({ data: { name: publisher.name, publisherId }, select: { id: true, name: true } });
    return saved;
  } catch (error) {
    // Two staff at once: the other save made it; theirs is the answer.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const made = await linked();
      if (made) return made;
      throw conflict('publisherId', NAME_TAKEN);
    }
    throw error;
  }
}
