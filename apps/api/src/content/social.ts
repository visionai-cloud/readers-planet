import type { PrismaClient } from '@rp/db';
import { MAX_SOCIAL_POSTS, SOCIAL_POSTS_SHOWN, type SocialPost } from '@rp/shared/social';
import type { FastifyBaseLogger } from 'fastify';
import { COVER_TYPES, type CoverStore, type ImageKind } from '../catalog/covers';
import { ApiProblem } from '../errors';
import { contentHash, fileExtension } from '../storage';

// "From our shelves to your feed": posts from the shop's social pages, each a picture in the public covers bucket and
// the link to the post, in the order staff set. The home page shows the first six.

const POST = { id: true, imagePath: true, url: true, label: true } as const;
const ORDER = [{ position: 'asc' as const }, { id: 'asc' as const }];
const notFound = () => new ApiProblem(404, 'NOT_FOUND', 'Post not found');

/** Every post in order, for staff; or the first six, for the home page. */
export function socialPosts(
  db: Pick<PrismaClient, 'socialPost'>,
  { shown = false }: { shown?: boolean } = {},
): Promise<SocialPost[]> {
  return db.socialPost.findMany({ orderBy: ORDER, select: POST, ...(shown ? { take: SOCIAL_POSTS_SHOWN } : {}) });
}

/** Keeps a post's picture: `social/<content hash>.<ext>`, so a new picture gets a new address. */
export async function storeSocialImage(
  store: CoverStore,
  file: Buffer,
  kind: ImageKind,
): Promise<{ imagePath: string }> {
  const imagePath = `social/${contentHash(file)}.${fileExtension(kind)}`;
  await store.put(imagePath, file, COVER_TYPES[kind]);
  return { imagePath };
}

/** Adds a post at the end (after the first six, it waits its turn). One change at a time, so the limit holds. */
export async function addSocialPost(
  db: PrismaClient,
  post: { imagePath: string; url: string; label: string },
): Promise<SocialPost[]> {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('social-posts'))`;
    const last = await tx.socialPost.aggregate({ _max: { position: true }, _count: true });
    if (last._count >= MAX_SOCIAL_POSTS) {
      throw new ApiProblem(
        409,
        'TOO_MANY_POSTS',
        `The store keeps up to ${MAX_SOCIAL_POSTS} posts. Remove an old one to add another.`,
      );
    }
    await tx.socialPost.create({ data: { ...post, position: (last._max.position ?? -1) + 1 } });
    return socialPosts(tx);
  });
}

/** Changes a post's link or label. */
export async function updateSocialPost(
  db: PrismaClient,
  id: string,
  patch: { url?: string; label?: string },
): Promise<SocialPost[]> {
  const { count } = await db.socialPost.updateMany({ where: { id }, data: patch });
  if (!count) throw notFound();
  return socialPosts(db);
}

/** Puts the posts in a new order: every one of them, once. */
export async function orderSocialPosts(db: PrismaClient, ids: string[]): Promise<SocialPost[]> {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('social-posts'))`;
    const current = new Set((await socialPosts(tx)).map((p) => p.id));
    if (current.size !== ids.length || !ids.every((id) => current.has(id))) {
      throw new ApiProblem(409, 'POSTS_CHANGED', 'The posts changed meanwhile. Reload the page and try again.');
    }
    await tx.$executeRaw`
      UPDATE "SocialPost" p SET position = o.ord - 1
      FROM unnest(${ids}::uuid[]) WITH ORDINALITY AS o(id, ord)
      WHERE p.id = o.id`;
    return socialPosts(tx);
  });
}

/**
 * Takes a post off, and its picture out of the bucket unless another post shows the same one (if that fails, the
 * post is still gone: a leftover file is only storage).
 */
export async function removeSocialPost(
  db: PrismaClient,
  store: CoverStore,
  id: string,
  log: FastifyBaseLogger,
): Promise<SocialPost[]> {
  const post = await db.socialPost.findUnique({ where: { id }, select: { imagePath: true } });
  if (!post) throw notFound();
  await db.socialPost.delete({ where: { id } });
  const shared = await db.socialPost.count({ where: { imagePath: post.imagePath } });
  if (!shared) {
    await store
      .remove(post.imagePath)
      .catch((err: unknown) => log.warn({ err, path: post.imagePath }, 'social picture not removed'));
  }
  return socialPosts(db);
}
