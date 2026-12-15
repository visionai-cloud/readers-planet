import { Prisma } from '@rp/db';

/**
 * The one rule for a book shoppers can see: an active work with at least one active edition, linked to at least
 * one of `categoryIds` (the visible categories, or a category subtree). Listings, category counts and book pages
 * all use this, so they can't disagree about what is visible. `work` is the SQL alias of the "Work" row.
 * Pass `categoryIds: null` only when the query already joins the work to one of the visible categories, and
 * `editionJoined: true` only when it already joins an active edition of the work.
 */
export function visibleWork(work: string, categoryIds: string[] | null, { editionJoined = false } = {}): Prisma.Sql {
  const w = Prisma.raw(`"${work.replace(/"/g, '')}"`);
  return Prisma.sql`(${w}."isActive"
    ${editionJoined ? Prisma.empty : Prisma.sql`AND EXISTS (SELECT 1 FROM "Edition" ve WHERE ve."workId" = ${w}.id AND ve."isActive")`}
    ${categoryIds ? Prisma.sql`AND EXISTS (SELECT 1 FROM "WorkCategory" vc WHERE vc."workId" = ${w}.id AND vc."categoryId" = ANY(${categoryIds}::uuid[]))` : Prisma.empty})`;
}
