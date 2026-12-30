import type { PrismaClient } from '@rp/db';
import { normalizePakistaniMobile } from '@rp/shared';
import {
  MAX_ADDRESSES,
  MAX_WISHLIST,
  type AccountAddress,
  type AccountOrderSummary,
  type AccountProfile,
  type AddressInput,
  type AddressLabel,
  type OrderClaim,
  type ProfilePatch,
} from '@rp/shared/account';
import type { WorkCard } from '@rp/shared/catalog';
import { workCards } from '../catalog/listing';
import { visibleWork } from '../catalog/visibility';
import { linkToken, orderByLink } from '../checkout/checkout';
import { countAttempt } from '../attempts';
import { ApiProblem } from '../errors';

// A signed-in customer's own things: profile, orders, saved addresses and wishlist. Every function takes the
// customer's id from their session (routes/account.ts), never from the request.

const NOT_FOUND = (what: string) => new ApiProblem(404, 'NOT_FOUND', `${what} not found`);
type Tx = Parameters<Parameters<PrismaClient['$transaction']>[0]>[0];

/** One change at a time to a customer's addresses or wishlist, so their rules (one default, the limits) hold. */
const lockCustomer = (tx: Tx, userId: string) =>
  tx.$queryRaw`SELECT 1 FROM "User" WHERE id = ${userId}::uuid FOR UPDATE`;

/**
 * The wishlist's books that shoppers can still see (categoryIds: the visible categories). A book staff hide stays on
 * the list, uncounted, and comes back if they show it again.
 */
const visibleWishlist = (db: PrismaClient | Tx, userId: string, categoryIds: string[]) =>
  db.$queryRaw<{ workId: string; slug: string }[]>`
    SELECT w.id AS "workId", w.slug FROM "WishlistItem" i JOIN "Work" w ON w.id = i."workId"
    WHERE i."userId" = ${userId}::uuid AND ${visibleWork('w', categoryIds)}`;

export async function accountProfile(db: PrismaClient, userId: string, categoryIds: string[]): Promise<AccountProfile> {
  const [user, wished] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, email: true, phone: true } }),
    visibleWishlist(db, userId, categoryIds),
  ]);
  return { name: user.name, email: user.email ?? '', phone: user.phone, wishlistCount: wished.length };
}

export async function updateProfile(
  db: PrismaClient,
  userId: string,
  patch: ProfilePatch,
  categoryIds: string[],
): Promise<AccountProfile> {
  if (patch.phone) {
    const other = await db.user.findUnique({ where: { phone: patch.phone }, select: { id: true } });
    if (other && other.id !== userId) {
      throw new ApiProblem(409, 'PHONE_TAKEN', 'Another account uses this mobile number.', [
        { path: 'body.phone', message: 'Another account uses this mobile number' },
      ]);
    }
  }
  await db.user.update({ where: { id: userId }, data: { name: patch.name, phone: patch.phone } });
  return accountProfile(db, userId, categoryIds);
}

/** The customer's orders, newest first (the latest 100), each with the link to its own page. */
export async function accountOrders(db: PrismaClient, userId: string, secret: string): Promise<AccountOrderSummary[]> {
  const orders = await db.order.findMany({
    where: { userId, checkoutId: { not: null } },
    orderBy: { placedAt: 'desc' },
    take: 100,
    include: {
      items: {
        orderBy: { id: 'asc' },
        select: {
          title: true,
          quantity: true,
          editionId: true,
          edition: {
            select: { coverPath: true, titleAsPrintedUr: true, work: { select: { slug: true, titleUr: true } } },
          },
        },
      },
    },
  });
  return orders.map((o) => ({
    number: o.number,
    token: linkToken(secret, o.checkoutId!),
    placedAt: o.placedAt.toISOString(),
    status: o.status,
    fulfilmentStatus: o.fulfilmentStatus,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    totalPaisa: o.totalPaisa,
    items: o.items.map((i) => ({
      title: i.title,
      titleUr: i.edition?.titleAsPrintedUr ?? i.edition?.work.titleUr ?? null,
      quantity: i.quantity,
      editionId: i.editionId,
      coverPath: i.edition?.coverPath ?? null,
      workSlug: i.edition?.work.slug ?? null,
    })),
  }));
}

/**
 * A guest order taken into the account, by whoever has its link (number and secret): ordering as a guest, then
 * creating an account from the order page. An order already in another account stays there.
 */
/**
 * Takes a guest order into the account: whoever has the order's link (number and secret) and, since links get passed
 * on, also either signed up with the email given at checkout or confirms the mobile number on the order. Guesses at
 * the number are limited per account and per order. An order already in another account stays there.
 */
export async function claimOrder(
  db: PrismaClient,
  userId: string,
  { number, token, phone }: OrderClaim,
): Promise<{ number: number }> {
  const id = await orderByLink(db, number, token);
  if (!id) throw NOT_FOUND('Order');
  const [order, user] = await Promise.all([
    db.order.findUniqueOrThrow({ where: { id }, select: { userId: true, email: true, phone: true } }),
    db.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } }),
  ]);
  if (order.userId === userId) return { number };
  if (order.userId) throw IN_ANOTHER_ACCOUNT();
  const sameEmail = !!order.email && !!user.email && order.email.toLowerCase() === user.email.toLowerCase();
  if (!sameEmail) {
    if (phone === undefined) {
      throw new ApiProblem(403, 'CONFIRM_PHONE', 'Enter the mobile number you gave for this order.');
    }
    const [byUser, byOrder] = await Promise.all([
      countAttempt(db, `claim:user:${userId}`, CLAIM_WINDOW_MS),
      countAttempt(db, `claim:order:${number}`, CLAIM_WINDOW_MS),
    ]);
    if (byUser! > CLAIM_TRIES || byOrder! > CLAIM_TRIES * 2) {
      throw new ApiProblem(
        429,
        'TOO_MANY_ATTEMPTS',
        'Too many tries. Wait an hour, or message us on WhatsApp with your order number.',
      );
    }
    if (normalizePakistaniMobile(phone) !== order.phone) {
      const message = 'That isn’t the number on this order';
      throw new ApiProblem(400, 'VALIDATION_FAILED', 'Some fields are invalid.', [{ path: 'body.phone', message }]);
    }
  }
  const taken = await db.order.updateMany({ where: { id, userId: null }, data: { userId } });
  if (!taken.count) throw IN_ANOTHER_ACCOUNT();
  return { number };
}

const CLAIM_TRIES = 5;
const CLAIM_WINDOW_MS = 60 * 60 * 1000;
const IN_ANOTHER_ACCOUNT = () =>
  new ApiProblem(409, 'ORDER_IN_ANOTHER_ACCOUNT', 'This order is already in another account.');

// ─── Addresses ──────────────────────────────────────────────────────────────────

const addressOf = (a: {
  id: string;
  label: string | null;
  recipientName: string;
  phone: string;
  city: string;
  area: string;
  line1: string;
  landmark: string | null;
  isDefault: boolean;
}): AccountAddress => ({ ...a, label: a.label as AddressLabel | null });

/** Default first, then newest. */
export async function listAddresses(db: PrismaClient, userId: string): Promise<AccountAddress[]> {
  const rows = await db.address.findMany({
    where: { userId },
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
  });
  return rows.map(addressOf);
}

/** A new address. The first one is the default whatever was asked; a new default replaces the old one. */
export async function createAddress(db: PrismaClient, userId: string, input: AddressInput): Promise<AccountAddress> {
  return db.$transaction(async (tx) => {
    await lockCustomer(tx, userId);
    const count = await tx.address.count({ where: { userId } });
    if (count >= MAX_ADDRESSES) {
      throw new ApiProblem(
        409,
        'TOO_MANY_ADDRESSES',
        `You can save up to ${MAX_ADDRESSES} addresses. Remove one first.`,
      );
    }
    const isDefault = input.isDefault || count === 0;
    if (isDefault) await tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
    return addressOf(await tx.address.create({ data: { ...input, userId, isDefault } }));
  });
}

/** Changes an address. It can be made the default, but not un-made: choose another as default instead. */
export async function updateAddress(
  db: PrismaClient,
  userId: string,
  id: string,
  input: AddressInput,
): Promise<AccountAddress> {
  return db.$transaction(async (tx) => {
    await lockCustomer(tx, userId);
    const current = await tx.address.findFirst({ where: { id, userId }, select: { isDefault: true } });
    if (!current) throw NOT_FOUND('Address');
    const isDefault = current.isDefault || input.isDefault;
    if (isDefault && !current.isDefault) {
      await tx.address.updateMany({ where: { userId, isDefault: true }, data: { isDefault: false } });
    }
    return addressOf(await tx.address.update({ where: { id }, data: { ...input, isDefault } }));
  });
}

/** Removes an address. If it was the default, the newest remaining one takes its place. */
export async function deleteAddress(db: PrismaClient, userId: string, id: string): Promise<void> {
  await db.$transaction(async (tx) => {
    await lockCustomer(tx, userId);
    const removed = await tx.address.findFirst({ where: { id, userId }, select: { isDefault: true } });
    if (!removed) throw NOT_FOUND('Address');
    await tx.address.delete({ where: { id } });
    if (!removed.isDefault) return;
    const next = await tx.address.findFirst({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true },
    });
    if (next) await tx.address.update({ where: { id: next.id }, data: { isDefault: true } });
  });
}

// ─── Wishlist ───────────────────────────────────────────────────────────────────

/** The books on the wishlist that shoppers can still see, newest first. */
export async function wishlist(db: PrismaClient, userId: string, categoryIds: string[]): Promise<WorkCard[]> {
  const rows = await db.wishlistItem.findMany({
    where: { userId },
    orderBy: [{ createdAt: 'desc' }, { workId: 'asc' }],
    select: { workId: true },
  });
  return workCards(
    db,
    rows.map((r) => r.workId),
    categoryIds,
  );
}

/** Which books shoppers can see are on it (slugs), for the hearts on cards and book pages. */
export async function wishlistSlugs(db: PrismaClient, userId: string, categoryIds: string[]): Promise<string[]> {
  return (await visibleWishlist(db, userId, categoryIds)).map((r) => r.slug);
}

/** Adds a book shoppers can see. Adding one already there changes nothing. */
export async function addToWishlist(db: PrismaClient, userId: string, slug: string, categoryIds: string[]) {
  const [work] = await db.$queryRaw<{ id: string }[]>`
    SELECT w.id FROM "Work" w WHERE w.slug = ${slug} AND ${visibleWork('w', categoryIds)}`;
  if (!work) throw NOT_FOUND('Book');
  await db.$transaction(async (tx) => {
    await lockCustomer(tx, userId);
    const there = await tx.wishlistItem.findUnique({ where: { userId_workId: { userId, workId: work.id } } });
    if (there) return;
    if ((await visibleWishlist(tx, userId, categoryIds)).length >= MAX_WISHLIST) {
      throw new ApiProblem(409, 'WISHLIST_FULL', `Your wishlist holds up to ${MAX_WISHLIST} books. Remove one first.`);
    }
    await tx.wishlistItem.create({ data: { userId, workId: work.id } });
  });
}

/**
 * A guest's saved books (slugs), taken in on sign-in: the ones shoppers can see and not on the list yet, while there
 * is room. Says how many were added.
 */
export async function mergeWishlist(db: PrismaClient, userId: string, slugs: string[], categoryIds: string[]) {
  if (slugs.length === 0) return { added: 0 };
  return db.$transaction(async (tx) => {
    await lockCustomer(tx, userId);
    const found = await tx.$queryRaw<{ id: string; slug: string }[]>`
      SELECT w.id, w.slug FROM "Work" w WHERE w.slug = ANY(${slugs}::text[]) AND ${visibleWork('w', categoryIds)}`;
    const have = new Set(
      (await tx.wishlistItem.findMany({ where: { userId }, select: { workId: true } })).map((r) => r.workId),
    );
    const room = MAX_WISHLIST - (await visibleWishlist(tx, userId, categoryIds)).length;
    const bySlug = new Map(found.map((w) => [w.slug, w.id]));
    const add = [...new Set(slugs)]
      .map((slug) => bySlug.get(slug))
      .filter((id): id is string => !!id && !have.has(id))
      .slice(0, Math.max(0, room));
    // The guest's order (newest first) kept: each a millisecond older than the one before.
    const now = Date.now();
    if (add.length) {
      await tx.wishlistItem.createMany({
        data: add.map((workId, i) => ({ userId, workId, createdAt: new Date(now - i) })),
      });
    }
    return { added: add.length };
  });
}

/** Removes a book. Removing one that isn't there changes nothing. */
export async function removeFromWishlist(db: PrismaClient, userId: string, slug: string) {
  await db.wishlistItem.deleteMany({ where: { userId, work: { slug } } });
}
