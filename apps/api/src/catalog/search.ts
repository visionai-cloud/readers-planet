import { Prisma } from '@rp/db';
import type { SearchTerm } from '@rp/shared';

const { sql, empty } = Prisma;

/** Urdu columns are compared folded (no vowel marks, Urdu letters), the same way search terms are (foldUrdu). */
const fold = (column: Prisma.Sql) => sql`app.urdu_fold(${column})`;
/**
 * "Close enough" typo match: pg_trgm word similarity at or above its default threshold (0.6), written as the
 * `<%` operator so the GIN trigram indexes can serve it. 0.6 accepts about one typo per word.
 */
const near = (s: SearchTerm, column: Prisma.Sql) => sql`${s.text}::text OPERATOR(extensions.<%) ${column}`;
const similarity = (s: SearchTerm, column: Prisma.Sql) => sql`extensions.word_similarity(${s.text}::text, ${column})`;

/**
 * A contributor (alias `c`) matches: English or Urdu name, or another spelling, by substring or close typo. Every
 * condition reads one Contributor column (or the folded spellings) with a trigram index behind it.
 */
export function contributorMatch(s: SearchTerm): Prisma.Sql {
  return sql`(c.name ILIKE ${s.contains} OR ${fold(sql`c."nameUr"`)} ILIKE ${s.contains} OR app.fold_all(c.aliases) ILIKE ${s.contains}
    OR ${near(s, sql`c.name`)} OR ${near(s, fold(sql`c."nameUr"`))} OR ${near(s, sql`app.fold_all(c.aliases)`)})`;
}

/** How well a contributor (alias `c`) matches, 0–1, whichever of their names or spellings is closest. */
export function contributorScore(s: SearchTerm): Prisma.Sql {
  return sql`GREATEST(
    ${similarity(s, sql`c.name`)},
    ${similarity(s, fold(sql`c."nameUr"`))},
    (SELECT max(${similarity(s, fold(sql`alias`))}) FROM unnest(c.aliases) AS alias))`;
}

/**
 * Ids of works matching the search. Each branch reads one table, so each can use its trigram (or ISBN) index:
 * work titles in English or Urdu, printed titles and ISBN, contributors, publishers. Edition-level matches count only
 * active editions, so a deactivated edition's ISBN, printed title or publisher never finds the book.
 */
export function searchHits(s: SearchTerm): Prisma.Sql {
  return sql`(
    SELECT sw.id FROM "Work" sw
    WHERE sw.title ILIKE ${s.contains} OR ${fold(sql`sw."titleUr"`)} ILIKE ${s.contains}
      OR ${near(s, sql`sw.title`)} OR ${near(s, fold(sql`sw."titleUr"`))}
    UNION
    SELECT se."workId" FROM "Edition" se
    WHERE se."isActive" AND (se."titleAsPrinted" ILIKE ${s.contains} OR ${fold(sql`se."titleAsPrintedUr"`)} ILIKE ${s.contains}
      ${s.isbn ? sql`OR se."isbn13" = ${s.isbn}` : empty})
    UNION
    -- People and publishers are found by their own indexes first, then their books through the foreign-key indexes.
    SELECT sc."workId" FROM "WorkContributor" sc
    WHERE sc."contributorId" IN (SELECT c.id FROM "Contributor" c WHERE ${contributorMatch(s)})
    UNION
    SELECT sp."workId" FROM "Edition" sp
    WHERE sp."isActive" AND sp."publisherId" IN (SELECT p.id FROM "Publisher" p WHERE p.name ILIKE ${s.contains}))`;
}

/**
 * Whether edition `e` (publisher `p`) is itself what matched: its ISBN, printed title or publisher. The card then
 * shows that edition rather than another one of the same book.
 */
export function editionMatch(s: SearchTerm): Prisma.Sql {
  return sql`(${s.isbn ? sql`e."isbn13" = ${s.isbn} OR` : empty} e."titleAsPrinted" ILIKE ${s.contains}
    OR ${fold(sql`e."titleAsPrintedUr"`)} ILIKE ${s.contains} OR p.name ILIKE ${s.contains}) IS TRUE`;
}

/**
 * Relevance of work `w`, computed once per work. `isbnHit` says whether the shown edition is the one whose ISBN was
 * searched. Order: exact ISBN, then exact or starts-with title (English or Urdu), then the closest title or
 * contributor name (any spelling); ties go to the title closest as a whole.
 */
export function searchScore(s: SearchTerm, isbnHit: Prisma.Sql): Prisma.Sql {
  return sql`GREATEST(
    CASE WHEN ${isbnHit} THEN 10 ELSE 0 END,
    CASE WHEN lower(w.title) = ${s.text} OR ${fold(sql`w."titleUr"`)} = ${s.text} THEN 3
         WHEN lower(w.title) LIKE ${s.startsWith} OR ${fold(sql`w."titleUr"`)} LIKE ${s.startsWith} THEN 2 ELSE 0 END,
    ${similarity(s, sql`w.title`)},
    ${similarity(s, fold(sql`w."titleUr"`))},
    (SELECT max(${contributorScore(s)}) FROM "WorkContributor" sc JOIN "Contributor" c ON c.id = sc."contributorId"
      WHERE sc."workId" = w.id),
    0)
    + 0.5 * extensions.similarity(${s.text}::text, w.title)`;
}
