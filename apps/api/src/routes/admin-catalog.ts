import type { PrismaClient } from '@rp/db';
import {
  adminWorksQuerySchema,
  COVER_MEDIA_TYPES,
  COVER_TOO_LARGE,
  contributorInputSchema,
  editionInputSchema,
  editionPatchSchema,
  lookupQuerySchema,
  MAX_COVER_BYTES,
  publisherInputSchema,
  workInputSchema,
  workPatchSchema,
  type AdminWorksQuery,
  type EditionInput,
  type EditionPatch,
  type WorkInput,
  type WorkPatch,
} from '@rp/shared/catalog-admin';
import { MAX_IMPORT_BYTES } from '@rp/shared/catalog-import';
import type { FastifyBaseLogger, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import {
  allCategories,
  createContributor,
  createEdition,
  createPublisher,
  createWork,
  findContributors,
  findPublishers,
  getAdminWork,
  notFound,
  listAdminWorks,
  updateEdition,
  updateWork,
} from '../catalog/admin';
import { importCatalog } from '../catalog/import';
import { COVER_TYPES, coverPathFor, imageKind, unavailableCoverStore, type CoverStore } from '../catalog/covers';
import { ApiProblem } from '../errors';

const idParams = z.object({ id: z.uuid() });
type Id = { id: string };

/**
 * Staff's catalog editing, under /api/v1/admin/catalog (the admin guard runs first: routes/admin.ts). Every change
 * clears the category cache, so the store's category counts follow at once; the storefront's own cache (60 s) shows
 * other changes within a minute.
 */
export const adminCatalogRoutes: FastifyPluginAsync<{ db: PrismaClient; covers?: CoverStore }> = async (
  app,
  { db, covers = unavailableCoverStore },
) => {
  const changed = () => app.categoryCache.invalidate();
  app.register(coverRoutes, { db, covers });

  // A CSV file of editions: checked (`apply: false`), or saved when it has no errors. See catalog/import.ts.
  app.post(
    '/import',
    {
      schema: { body: z.object({ csv: z.string().max(MAX_IMPORT_BYTES), apply: z.boolean().default(false) }).strict() },
      // The JSON around the file adds a little; escaped Urdu text can double its size.
      bodyLimit: MAX_IMPORT_BYTES * 2 + 1024,
      config: { tooLargeMessage: 'This file is over 2 MB. Split it into smaller files.' },
    },
    async (request) => {
      const { csv, apply } = request.body as { csv: string; apply: boolean };
      const report = await importCatalog(db, csv, apply);
      if (report.applied) changed();
      return report;
    },
  );

  app.get('/works', { schema: { querystring: adminWorksQuerySchema } }, async (request) =>
    listAdminWorks(db, request.query as AdminWorksQuery),
  );

  app.get('/works/:id', { schema: { params: idParams } }, async (request) => {
    const work = await getAdminWork(db, (request.params as Id).id);
    if (!work) throw notFound('Book');
    return work;
  });

  app.post('/works', { schema: { body: workInputSchema } }, async (request, reply) => {
    const work = await createWork(db, request.body as WorkInput);
    changed();
    return reply.status(201).send(work);
  });

  app.patch('/works/:id', { schema: { params: idParams, body: workPatchSchema } }, async (request) => {
    const work = await updateWork(db, (request.params as Id).id, request.body as WorkPatch);
    changed();
    return work;
  });

  app.post(
    '/works/:id/editions',
    { schema: { params: idParams, body: editionInputSchema } },
    async (request, reply) => {
      const edition = await createEdition(db, (request.params as Id).id, request.body as EditionInput);
      changed();
      return reply.status(201).send(edition);
    },
  );

  app.patch('/editions/:id', { schema: { params: idParams, body: editionPatchSchema } }, async (request) => {
    const edition = await updateEdition(db, (request.params as Id).id, request.body as EditionPatch);
    changed();
    return edition;
  });

  app.get('/contributors', { schema: { querystring: lookupQuerySchema } }, async (request) => ({
    items: await findContributors(db, (request.query as { q: string }).q),
  }));

  app.post('/contributors', { schema: { body: contributorInputSchema } }, async (request, reply) =>
    reply.status(201).send(await createContributor(db, request.body as z.infer<typeof contributorInputSchema>)),
  );

  app.get('/publishers', { schema: { querystring: lookupQuerySchema } }, async (request) => ({
    items: await findPublishers(db, (request.query as { q: string }).q),
  }));

  app.post('/publishers', { schema: { body: publisherInputSchema } }, async (request, reply) =>
    reply.status(201).send(await createPublisher(db, request.body as z.infer<typeof publisherInputSchema>)),
  );

  app.get('/categories', async () => ({ categories: await allCategories(db) }));
};

/**
 * An edition's front cover: PUT the image itself (JPEG, PNG or WebP, up to 5 MB), or DELETE to go back to the drawn
 * cover. The file's type is read from its bytes and the browser's guess (from the file name) is ignored, so a PNG
 * saved as .jpg is stored as the PNG it is. A replaced or removed image is taken out of the bucket, so it stops being
 * served; if that fails the change still stands (a leftover file is only storage). Covers don't change what the store
 * lists, so the category cache is left alone.
 */
const coverRoutes: FastifyPluginAsync<{ db: PrismaClient; covers: CoverStore }> = async (app, { db, covers }) => {
  // Images (or bytes of unknown type) only in this scope; other catalog routes keep taking JSON alone.
  app.addContentTypeParser(
    [...COVER_MEDIA_TYPES, 'application/octet-stream'],
    { parseAs: 'buffer' },
    (_r, body, done) => done(null, body),
  );
  const currentCover = async (id: string) => {
    const edition = await db.edition.findUnique({ where: { id }, select: { coverPath: true } });
    if (!edition) throw notFound('Edition');
    return edition.coverPath;
  };
  const removeOld = async (old: string | null, now: string | null, log: FastifyBaseLogger) => {
    if (!old || old === now) return;
    await covers.remove(old).catch((err: unknown) => log.warn({ err, path: old }, 'old cover not removed'));
  };

  app.put(
    '/editions/:id/cover',
    { schema: { params: idParams }, bodyLimit: MAX_COVER_BYTES, config: { tooLargeMessage: COVER_TOO_LARGE } },
    async (request) => {
      const { id } = request.params as Id;
      const file = Buffer.isBuffer(request.body) ? request.body : null;
      const kind = file && imageKind(file);
      if (!file || !kind) throw new ApiProblem(400, 'NOT_AN_IMAGE', 'This file isn’t a JPEG, PNG or WebP image.');
      const old = await currentCover(id);
      const coverPath = coverPathFor(id, file, kind);
      await covers.put(coverPath, file, COVER_TYPES[kind]);
      await db.edition.update({ where: { id }, data: { coverPath } });
      await removeOld(old, coverPath, request.log);
      return { coverPath };
    },
  );

  app.delete('/editions/:id/cover', { schema: { params: idParams } }, async (request) => {
    const { id } = request.params as Id;
    const old = await currentCover(id);
    await db.edition.update({ where: { id }, data: { coverPath: null } });
    await removeOld(old, null, request.log);
    return { coverPath: null };
  });
};
