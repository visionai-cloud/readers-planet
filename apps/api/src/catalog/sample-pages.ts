import type { PrismaClient } from '@rp/db';
import { MAX_SAMPLE_PAGES, type SamplePage } from '@rp/shared/look-inside';
import type { FastifyBaseLogger } from 'fastify';
import { ApiProblem } from '../errors';
import { contentHash, fileExtension } from '../storage';
import { notFound } from './admin';
import { COVER_TYPES, type CoverStore, type ImageKind } from './covers';

// Look inside: an edition's sample pages, images in the public covers bucket beside its cover, in the order staff set;
// and its flip-through video, a YouTube link (the store loads the player only when a shopper taps Play).

/** `editions/<id>/pages/<hash>.jpg`: named by its content, like covers (covers.ts), so caches never show an old one. */
export const samplePagePathFor = (editionId: string, file: Buffer, kind: ImageKind) =>
  `editions/${editionId}/pages/${contentHash(file)}.${fileExtension(kind)}`;

const PAGE = { id: true, path: true, caption: true } as const;

/** An edition's pages in order (ties, from two uploads at once, by id). */
export function samplePages(db: Pick<PrismaClient, 'samplePage'>, editionId: string): Promise<SamplePage[]> {
  return db.samplePage.findMany({ where: { editionId }, orderBy: [{ position: 'asc' }, { id: 'asc' }], select: PAGE });
}

async function mustExist(db: PrismaClient, editionId: string) {
  const edition = await db.edition.findUnique({ where: { id: editionId }, select: { id: true } });
  if (!edition) throw notFound('Edition');
}

const tooMany = () =>
  new ApiProblem(
    409,
    'TOO_MANY_PAGES',
    `An edition shows up to ${MAX_SAMPLE_PAGES} sample pages. Remove one to add another.`,
  );

/**
 * Adds a page at the end. The same image twice is refused (it would be one file for two pages). The file goes to the
 * bucket first; if the page then can't be added (another upload took the last place), the file stays as a leftover,
 * which is only storage.
 */
export async function addSamplePage(
  db: PrismaClient,
  store: CoverStore,
  editionId: string,
  file: Buffer,
  kind: ImageKind,
): Promise<SamplePage[]> {
  await mustExist(db, editionId);
  if ((await db.samplePage.count({ where: { editionId } })) >= MAX_SAMPLE_PAGES) throw tooMany();
  const path = samplePagePathFor(editionId, file, kind);
  const same = await db.samplePage.findUnique({ where: { editionId_path: { editionId, path } }, select: { id: true } });
  if (same) throw new ApiProblem(409, 'SAME_PAGE', 'This page is already in the edition’s Look inside.');
  await store.put(path, file, COVER_TYPES[kind]);
  return db.$transaction(async (tx) => {
    // One change at a time per edition, so the count and the place at the end hold.
    await tx.$queryRaw`SELECT 1 FROM "Edition" WHERE id = ${editionId}::uuid FOR UPDATE`;
    const pages = await samplePages(tx, editionId);
    if (pages.length >= MAX_SAMPLE_PAGES) throw tooMany();
    const last = await tx.samplePage.aggregate({ where: { editionId }, _max: { position: true } });
    await tx.samplePage.create({ data: { editionId, path, position: (last._max.position ?? -1) + 1 } });
    return samplePages(tx, editionId);
  });
}

/** Sets or clears a page's caption ("Contents", "Chapter 1, p. 13"). */
export async function captionSamplePage(
  db: PrismaClient,
  editionId: string,
  pageId: string,
  caption: string | null,
): Promise<SamplePage[]> {
  const { count } = await db.samplePage.updateMany({ where: { id: pageId, editionId }, data: { caption } });
  if (!count) throw notFound('Page');
  return samplePages(db, editionId);
}

/** Puts the pages in a new order: every one of the edition's pages, once. */
export async function orderSamplePages(db: PrismaClient, editionId: string, ids: string[]): Promise<SamplePage[]> {
  await mustExist(db, editionId);
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Edition" WHERE id = ${editionId}::uuid FOR UPDATE`;
    const current = new Set((await samplePages(tx, editionId)).map((p) => p.id));
    if (current.size !== ids.length || !ids.every((id) => current.has(id))) {
      throw new ApiProblem(409, 'PAGES_CHANGED', 'The pages changed meanwhile. Reload the page and try again.');
    }
    await tx.$executeRaw`
      UPDATE "SamplePage" p SET position = o.ord - 1
      FROM unnest(${ids}::uuid[]) WITH ORDINALITY AS o(id, ord)
      WHERE p.id = o.id AND p."editionId" = ${editionId}::uuid`;
    return samplePages(tx, editionId);
  });
}

/** Takes a page off, and its image out of the bucket (if that fails the page is still gone: a leftover file). */
export async function removeSamplePage(
  db: PrismaClient,
  store: CoverStore,
  editionId: string,
  pageId: string,
  log: FastifyBaseLogger,
): Promise<SamplePage[]> {
  const page = await db.samplePage.findFirst({ where: { id: pageId, editionId }, select: { id: true, path: true } });
  if (!page) throw notFound('Page');
  await db.samplePage.delete({ where: { id: page.id } });
  await store.remove(page.path).catch((err: unknown) => log.warn({ err, path: page.path }, 'sample page not removed'));
  return samplePages(db, editionId);
}

/** Sets the edition's flip-through video (a link as editionVideoSchema keeps it), or takes it off with null. */
export async function setEditionVideo(
  db: PrismaClient,
  editionId: string,
  videoUrl: string | null,
): Promise<{ videoUrl: string | null }> {
  const { count } = await db.edition.updateMany({ where: { id: editionId }, data: { videoUrl } });
  if (!count) throw notFound('Edition');
  return { videoUrl };
}
