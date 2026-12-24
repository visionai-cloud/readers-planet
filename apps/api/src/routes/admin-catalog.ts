import type { PrismaClient } from '@rp/db';
import {
  adminWorksQuerySchema,
  bulkWorksSchema,
  type BulkWorksInput,
  categoryInputSchema,
  categoryPatchSchema,
  COVER_MEDIA_TYPES,
  COVER_TOO_LARGE,
  contributorInputSchema,
  contributorPatchSchema,
  directoryQuerySchema,
  editionInputSchema,
  editionPatchSchema,
  editionStockSchema,
  lookupQuerySchema,
  MAX_COVER_BYTES,
  peopleQuerySchema,
  PHOTO_TOO_LARGE,
  publisherInputSchema,
  publisherPatchSchema,
  supplierFromPublisherSchema,
  supplierInputSchema,
  supplierPatchSchema,
  workInputSchema,
  workPatchSchema,
  type AdminContributorDetail,
  type AdminWorksQuery,
  type CategoryInput,
  type CategoryPatch,
  type ContributorPatch,
  type DirectoryQuery,
  type EditionInput,
  type EditionPatch,
  type EditionStock,
  type PeopleQuery,
  type PublisherPatch,
  type SupplierInput,
  type SupplierPatch,
  type WorkInput,
  type WorkPatch,
} from '@rp/shared/catalog-admin';
import { MAX_IMPORT_BYTES } from '@rp/shared/catalog-import';
import type { FastifyBaseLogger, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import {
  bulkUpdateWorks,
  createContributor,
  createEdition,
  createPublisher,
  createWork,
  findContributors,
  findPublishers,
  getAdminWork,
  notFound,
  listAdminWorks,
  setEditionStock,
  updateEdition,
  updateWork,
} from '../catalog/admin';
import { hasAuthorPage } from '../catalog/contributors';
import { importCatalog } from '../catalog/import';
import {
  adminCategories,
  createCategory,
  deleteCategory,
  deleteContributor,
  deletePublisher,
  getContributorForStaff,
  getPublisherForStaff,
  listContributors,
  listPublishers,
  updateCategory,
  updateContributor,
  updatePublisher,
} from '../catalog/taxonomy';
import {
  createSupplier,
  deleteSupplier,
  findSuppliers,
  getSupplierForStaff,
  listSuppliers,
  supplierForPublisher,
  supplierOptions,
  updateSupplier,
} from '../catalog/suppliers';
import {
  COVER_TYPES,
  coverPathFor,
  imageKind,
  photoPathFor,
  unavailableCoverStore,
  type CoverStore,
} from '../catalog/covers';
import { ApiProblem } from '../errors';
import { samplePageRoutes } from './admin-sample-pages';
import { duplicateRoutes } from './admin-duplicates';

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
  app.register(duplicateRoutes, { db });
  app.register(coverRoutes, { db, covers });
  app.register(samplePageRoutes, { db, covers });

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

  // Several books at once, from the list's ticks.
  app.post('/works/bulk', { schema: { body: bulkWorksSchema } }, async (request) => {
    const { visible } = await app.categoryCache.get();
    const result = await bulkUpdateWorks(db, request.body as BulkWorksInput, new Set(visible.map((c) => c.id)));
    changed();
    return result;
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

  app.put('/editions/:id/stock', { schema: { params: idParams, body: editionStockSchema } }, async (request, reply) => {
    const result = await setEditionStock(db, (request.params as Id).id, request.body as EditionStock);
    if ('changed' in result) {
      return reply.status(409).send({
        error: {
          code: 'STOCK_CHANGED',
          message: `The stock changed to ${result.changed} meanwhile (an order may have taken a copy). Check it and set it again.`,
          stockQty: result.changed,
        },
      });
    }
    changed();
    return result.edition;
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

  // The admin's lists of people and publishers, and each one's editor (catalog/taxonomy.ts).
  app.get('/contributors/list', { schema: { querystring: peopleQuerySchema } }, async (request) =>
    listContributors(db, request.query as PeopleQuery),
  );
  app.get('/contributors/:id', { schema: { params: idParams } }, async (request): Promise<AdminContributorDetail> => {
    const person = await getContributorForStaff(db, (request.params as Id).id);
    if (!person) throw notFound('Person');
    const { visible } = await app.categoryCache.get();
    return {
      ...person,
      hasStorePage: await hasAuthorPage(
        db,
        person.slug,
        visible.map((c) => c.id),
      ),
    };
  });
  app.patch('/contributors/:id', { schema: { params: idParams, body: contributorPatchSchema } }, async (request) => {
    const person = await updateContributor(db, (request.params as Id).id, request.body as ContributorPatch);
    changed();
    return person;
  });
  app.delete('/contributors/:id', { schema: { params: idParams } }, async (request) => {
    await deleteContributor(db, (request.params as Id).id);
    return { ok: true };
  });

  app.get('/publishers/list', { schema: { querystring: directoryQuerySchema } }, async (request) =>
    listPublishers(db, request.query as DirectoryQuery),
  );
  app.get('/publishers/:id', { schema: { params: idParams } }, async (request) => {
    const publisher = await getPublisherForStaff(db, (request.params as Id).id);
    if (!publisher) throw notFound('Publisher');
    return publisher;
  });
  app.patch('/publishers/:id', { schema: { params: idParams, body: publisherPatchSchema } }, async (request) => {
    const publisher = await updatePublisher(db, (request.params as Id).id, request.body as PublisherPatch);
    changed();
    return publisher;
  });
  app.delete('/publishers/:id', { schema: { params: idParams } }, async (request) => {
    await deletePublisher(db, (request.params as Id).id);
    return { ok: true };
  });

  // Suppliers: where the shop buys each edition (staff only; catalog/suppliers.ts). They don't change what the store
  // shows, so the category cache is left alone.
  app.get('/suppliers', { schema: { querystring: lookupQuerySchema } }, async (request) => ({
    items: await findSuppliers(db, (request.query as { q: string }).q),
  }));
  app.get('/suppliers/options', async () => ({ items: await supplierOptions(db) }));
  app.get('/suppliers/list', { schema: { querystring: directoryQuerySchema } }, async (request) =>
    listSuppliers(db, request.query as DirectoryQuery),
  );
  app.post('/suppliers', { schema: { body: supplierInputSchema } }, async (request, reply) =>
    reply.status(201).send(await createSupplier(db, request.body as SupplierInput)),
  );
  app.post('/suppliers/from-publisher', { schema: { body: supplierFromPublisherSchema } }, async (request) =>
    supplierForPublisher(db, (request.body as { publisherId: string }).publisherId),
  );
  app.get('/suppliers/:id', { schema: { params: idParams } }, async (request) => {
    const supplier = await getSupplierForStaff(db, (request.params as Id).id);
    if (!supplier) throw notFound('Supplier');
    return supplier;
  });
  app.patch('/suppliers/:id', { schema: { params: idParams, body: supplierPatchSchema } }, async (request) =>
    updateSupplier(db, (request.params as Id).id, request.body as SupplierPatch),
  );
  app.delete('/suppliers/:id', { schema: { params: idParams } }, async (request) => {
    await deleteSupplier(db, (request.params as Id).id);
    return { ok: true };
  });

  app.get('/categories', async () => ({ categories: await adminCategories(db) }));
  app.post('/categories', { schema: { body: categoryInputSchema } }, async (request, reply) => {
    const category = await createCategory(db, request.body as CategoryInput);
    changed();
    return reply.status(201).send(category);
  });
  app.patch('/categories/:id', { schema: { params: idParams, body: categoryPatchSchema } }, async (request) => {
    const category = await updateCategory(db, (request.params as Id).id, request.body as CategoryPatch);
    changed();
    return category;
  });
  app.delete('/categories/:id', { schema: { params: idParams } }, async (request) => {
    await deleteCategory(db, (request.params as Id).id);
    changed();
    return { ok: true };
  });
};

/**
 * An edition's front cover (and an author's photo, below): PUT the image itself (JPEG, PNG or WebP, up to 5 MB), or DELETE to go back to the drawn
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
    await covers.remove(old).catch((err: unknown) => log.warn({ err, path: old }, 'old image not removed'));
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

  // An author's photo, in the same bucket and by the same rules as covers; DELETE goes back to their initials.
  const currentPhoto = async (id: string) => {
    const person = await db.contributor.findUnique({ where: { id }, select: { photoPath: true } });
    if (!person) throw notFound('Person');
    return person.photoPath;
  };
  app.put(
    '/contributors/:id/photo',
    { schema: { params: idParams }, bodyLimit: MAX_COVER_BYTES, config: { tooLargeMessage: PHOTO_TOO_LARGE } },
    async (request) => {
      const { id } = request.params as Id;
      const file = Buffer.isBuffer(request.body) ? request.body : null;
      const kind = file && imageKind(file);
      if (!file || !kind) throw new ApiProblem(400, 'NOT_AN_IMAGE', 'This file isn’t a JPEG, PNG or WebP image.');
      const old = await currentPhoto(id);
      const photoPath = photoPathFor(id, file, kind);
      await covers.put(photoPath, file, COVER_TYPES[kind]);
      await db.contributor.update({ where: { id }, data: { photoPath } });
      await removeOld(old, photoPath, request.log);
      return { photoPath };
    },
  );
  app.delete('/contributors/:id/photo', { schema: { params: idParams } }, async (request) => {
    const { id } = request.params as Id;
    const old = await currentPhoto(id);
    await db.contributor.update({ where: { id }, data: { photoPath: null } });
    await removeOld(old, null, request.log);
    return { photoPath: null };
  });
};
