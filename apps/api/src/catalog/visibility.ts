import { Prisma } from '@rp/db';

/**
 * The one rule for a book shoppers can see: an active work with at least one active edition, linked to at least
 * one of `categoryIds` (the visible categories, or a category subtree). Listings, category counts and book pages
 * all use this, so they can't disagree about what is visible. `work` is the SQL alias of the "Work" row.
 */
export function visibleWork(work: string, categoryIds: string[]): Prisma.Sql {
  const w = Prisma.raw(`"${work.replace(/"/g, '')}"`);
  return Prisma.sql`(${w}."isActive"
    AND EXISTS (SELECT 1 FROM "Edition" ve WHERE ve."workId" = ${w}.id AND ve."isActive")
    AND EXISTS (SELECT 1 FROM "WorkCategory" vc WHERE vc."workId" = ${w}.id AND vc."categoryId" = ANY(${categoryIds}::uuid[])))`;
}
