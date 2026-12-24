import type { PrismaClient } from '@rp/db';
import type { DuplicatePair, DuplicatePerson, DuplicateReason } from '@rp/shared/duplicates';
import { ApiProblem } from '../errors';
import { notFound } from './admin';

// Possible duplicate people (design: admin/authors.html): two records that may be one person, typed differently on
// different books, as a catalog import can make them. Staff merge them, or say they are different people.

const MAX_PAIRS = 20;
/** pg_trgm similarity for "close spelling": "Umera Ahmed" and "Umera Ahmad" score about 0.7; different people less. */
const SPELLING = 0.6;

type Row = {
  aId: string;
  aSlug: string;
  aName: string;
  aNameUr: string | null;
  aWorks: number;
  aCreated: Date;
  bId: string;
  bSlug: string;
  bName: string;
  bNameUr: string | null;
  bWorks: number;
  bCreated: Date;
  why: DuplicateReason;
};

/**
 * People who may be one person: the same name once spaces and punctuation go ("Qudrat Ullah", "Qudratullah"), the
 * same Urdu name, names that sound alike (the same consonants: "Mohsin Hamid", "Mohsin Hameed"), or a close spelling.
 * Each kind is its own join, so each is cheap (the spelling one uses the trigram index on names). Pairs staff said
 * are different are left out. The one with more books is the one to keep (on a tie, the one added first). The pairs
 * with the most books between them first.
 */
export async function possibleDuplicates(db: PrismaClient): Promise<DuplicatePair[]> {
  const [, rows] = await db.$transaction([
    db.$executeRaw`SELECT set_config('pg_trgm.similarity_threshold', ${String(SPELLING)}, true)`,
    db.$queryRaw<Row[]>`
      WITH keys AS (
        SELECT id,
          lower(regexp_replace(name, '[^[:alnum:]]+', '', 'g')) AS squashed,
          -- The consonants alone, each once: Hamid and Hameed, Ahmed and Ahmad, Hasan and Hassan read the same.
          regexp_replace(regexp_replace(regexp_replace(lower(name), '[^a-z]+', '', 'g'), '[aeiouy]', '', 'g'),
            '(.)\\1+', '\\1', 'g') AS sound
        FROM "Contributor"
      ), pairs AS (
        SELECT a.id AS a, b.id AS b, 1 AS rank, 'spacing' AS why
        FROM keys a JOIN keys b ON a.squashed = b.squashed AND a.id < b.id WHERE a.squashed <> ''
        UNION ALL
        SELECT a.id, b.id, 2, 'urdu'
        FROM "Contributor" a JOIN "Contributor" b ON a."nameUr" = b."nameUr" AND a.id < b.id
        UNION ALL
        -- Short names have too few consonants to tell people apart by.
        SELECT a.id, b.id, 3, 'sound'
        FROM keys a JOIN keys b ON a.sound = b.sound AND a.id < b.id WHERE length(a.sound) >= 4
        UNION ALL
        SELECT a.id, b.id, 4, 'spelling'
        FROM "Contributor" a JOIN "Contributor" b ON a.name OPERATOR(extensions.%) b.name AND a.id < b.id
      ), best AS (
        SELECT DISTINCT ON (a, b) a, b, why FROM pairs ORDER BY a, b, rank
      ), counted AS (
        SELECT best.*,
          (SELECT count(DISTINCT "workId")::int FROM "WorkContributor" WHERE "contributorId" = best.a) AS "aWorks",
          (SELECT count(DISTINCT "workId")::int FROM "WorkContributor" WHERE "contributorId" = best.b) AS "bWorks"
        FROM best
        WHERE NOT EXISTS (SELECT 1 FROM "ContributorDistinct" d WHERE d."aId" = best.a AND d."bId" = best.b)
      )
      SELECT ca.id AS "aId", ca.slug AS "aSlug", ca.name AS "aName", ca."nameUr" AS "aNameUr", "aWorks",
        ca."createdAt" AS "aCreated",
        cb.id AS "bId", cb.slug AS "bSlug", cb.name AS "bName", cb."nameUr" AS "bNameUr", "bWorks",
        cb."createdAt" AS "bCreated", why
      FROM counted JOIN "Contributor" ca ON ca.id = counted.a JOIN "Contributor" cb ON cb.id = counted.b
      ORDER BY "aWorks" + "bWorks" DESC, ca.name, cb.name
      LIMIT ${MAX_PAIRS}`,
  ]);
  return rows.map((r) => {
    const a: DuplicatePerson = { id: r.aId, slug: r.aSlug, name: r.aName, nameUr: r.aNameUr, workCount: r.aWorks };
    const b: DuplicatePerson = { id: r.bId, slug: r.bSlug, name: r.bName, nameUr: r.bNameUr, workCount: r.bWorks };
    const aFirst = r.aWorks !== r.bWorks ? r.aWorks > r.bWorks : r.aCreated <= r.bCreated;
    return { keep: aFirst ? a : b, other: aFirst ? b : a, why: r.why };
  });
}

/**
 * Merges one person into another, in one transaction: their book and edition credits move (once, where both were
 * credited the same way), their page addresses lead to the kept person (their own, and the old ones that led to
 * them), their name and other spellings become the kept person's other spellings (so search and imports still find
 * them), and the kept person's blank Urdu name, biography or photo are filled from theirs. Then they go.
 */
export async function mergeContributors(
  db: PrismaClient,
  mergeId: string,
  keepId: string,
): Promise<{ id: string; slug: string; name: string }> {
  if (mergeId === keepId) throw new ApiProblem(400, 'SAME_PERSON', 'Choose two different people to merge.');
  return db.$transaction(async (tx) => {
    // One change to people's page addresses at a time (as renames: taxonomy.ts).
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('contributor-slugs'))`;
    const [keep, merge] = await Promise.all([
      tx.contributor.findUnique({ where: { id: keepId } }),
      tx.contributor.findUnique({ where: { id: mergeId } }),
    ]);
    if (!keep || !merge) throw notFound('Person');

    await tx.$executeRaw`
      INSERT INTO "WorkContributor" ("workId", "contributorId", role, position)
      SELECT "workId", ${keepId}::uuid, role, position FROM "WorkContributor" WHERE "contributorId" = ${mergeId}::uuid
      ON CONFLICT DO NOTHING`;
    await tx.$executeRaw`
      INSERT INTO "EditionContributor" ("editionId", "contributorId", role, position)
      SELECT "editionId", ${keepId}::uuid, role, position FROM "EditionContributor" WHERE "contributorId" = ${mergeId}::uuid
      ON CONFLICT DO NOTHING`;
    await tx.workContributor.deleteMany({ where: { contributorId: mergeId } });
    await tx.editionContributor.deleteMany({ where: { contributorId: mergeId } });
    await tx.contributorSlug.updateMany({ where: { contributorId: mergeId }, data: { contributorId: keepId } });
    // Their followers (alerts for new books) follow the kept person; someone following both keeps one follow (the
    // other goes with the merged person).
    await tx.$executeRaw`
      UPDATE "Alert" a SET "contributorId" = ${keepId}::uuid
      WHERE a."contributorId" = ${mergeId}::uuid AND a.kind = 'NEW_BOOKS' AND NOT EXISTS (
        SELECT 1 FROM "Alert" k WHERE k."userId" = a."userId" AND k.kind = 'NEW_BOOKS' AND k."contributorId" = ${keepId}::uuid)`;

    const seen = new Set([keep.name.toLowerCase()]);
    const aliases = [...keep.aliases, merge.name, ...merge.aliases].filter((a) => {
      const key = a.trim().toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    await tx.contributor.update({
      where: { id: keepId },
      data: {
        aliases,
        nameUr: keep.nameUr ?? merge.nameUr,
        bio: keep.bio ?? merge.bio,
        photoPath: keep.photoPath ?? merge.photoPath,
      },
    });
    await tx.contributor.delete({ where: { id: mergeId } });
    // Their address now leads to the kept person's page (it was theirs until a moment ago, so it is free).
    await tx.contributorSlug.create({ data: { slug: merge.slug, contributorId: keepId } });
    return { id: keep.id, slug: keep.slug, name: keep.name };
  });
}

/** Two people staff say are different: that pair isn't suggested again. Saying it twice is no change. */
export async function markDistinct(db: PrismaClient, a: string, b: string): Promise<void> {
  const [aId, bId] = [a.toLowerCase(), b.toLowerCase()].sort();
  const found = await db.contributor.count({ where: { id: { in: [aId!, bId!] } } });
  if (found < 2) throw notFound('Person');
  await db.contributorDistinct.upsert({
    where: { aId_bId: { aId: aId!, bId: bId! } },
    create: { aId: aId!, bId: bId! },
    update: {},
  });
}
