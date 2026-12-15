import { Prisma } from '@rp/db';
import type { SearchTerm } from '@rp/shared';

const { sql, empty } = Prisma;

/** How close a typo must be (pg_trgm word similarity, 0–1). 0.5 accepts "atomc habbits" for "Atomic Habits". */
const FUZZY = 0.5;
const similar = (text: string, column: Prisma.Sql) => sql`extensions.word_similarity(${text}::text, ${column})`;

/** A contributor (alias `c`) matches: name, Urdu name or another spelling, by substring or close typo. */
export function contributorMatch(s: SearchTerm): Prisma.Sql {
  return sql`(c.name ILIKE ${s.contains} OR c."nameUr" ILIKE ${s.contains} OR ${similar(s.text, sql`c.name`)} >= ${FUZZY}
    OR EXISTS (SELECT 1 FROM unnest(c.aliases) AS alias WHERE alias ILIKE ${s.contains} OR ${similar(s.text, sql`alias`)} >= ${FUZZY}))`;
}

/**
 * An edition `e` of work `w` (publisher `p`) matches the search: ISBN, title in English or Urdu (the work's or the
 * printed one), a contributor, or the publisher. Substring matches use the trigram indexes; typos use similarity.
 */
export function searchMatch(s: SearchTerm): Prisma.Sql {
  return sql`(
    ${s.isbn ? sql`e."isbn13" = ${s.isbn} OR` : empty}
    w.title ILIKE ${s.contains} OR w."titleUr" ILIKE ${s.contains}
    OR e."titleAsPrinted" ILIKE ${s.contains} OR e."titleAsPrintedUr" ILIKE ${s.contains}
    OR ${similar(s.text, sql`w.title`)} >= ${FUZZY}
    OR p.name ILIKE ${s.contains}
    OR EXISTS (SELECT 1 FROM "WorkContributor" sc JOIN "Contributor" c ON c.id = sc."contributorId"
      WHERE sc."workId" = w.id AND ${contributorMatch(s)}))`;
}

/**
 * Relevance: exact ISBN, then exact or starts-with title, then how close the title or a contributor's name is. Ties
 * go to the title closest as a whole, so "Atomic Habits" ranks above "Atomic Habits (Urdu)" for "atom".
 */
export function searchScore(s: SearchTerm): Prisma.Sql {
  return sql`GREATEST(
    ${s.isbn ? sql`CASE WHEN e."isbn13" = ${s.isbn} THEN 10 ELSE 0 END` : sql`0`},
    CASE WHEN lower(w.title) = ${s.text} OR w."titleUr" = ${s.text} THEN 3
         WHEN lower(w.title) LIKE ${s.startsWith} OR w."titleUr" LIKE ${s.startsWith} THEN 2 ELSE 0 END,
    ${similar(s.text, sql`w.title`)},
    COALESCE((SELECT max(${similar(s.text, sql`c.name`)}) FROM "WorkContributor" sc JOIN "Contributor" c ON c.id = sc."contributorId"
      WHERE sc."workId" = w.id), 0))
    + 0.5 * extensions.similarity(${s.text}::text, w.title)`;
}
