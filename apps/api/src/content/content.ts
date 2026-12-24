import type { PrismaClient } from '@rp/db';
import {
  HELP_PAGES,
  type BookRequest,
  helpPageOf,
  type HelpPage,
  type HelpPageInput,
  type HelpSlug,
  type StoreContent,
  type StoreSettings,
} from '@rp/shared/content';
import { countAttempt } from '../attempts';
import { ApiProblem } from '../errors';

// Store content staff manage in the admin: the store's details (footer, help lines), help and policy pages, and the
// books customers ask for. Nothing here is shown in the store until staff set or publish it.

const NOT_FOUND = () => new ApiProblem(404, 'NOT_FOUND', 'Page not found');
const SETTINGS_FIELDS = [
  'legalName',
  'ntn',
  'supportEmail',
  'address',
  'supportHours',
  'returnDays',
  'giftWrapPaisa',
  'instagram',
  'facebook',
  'tiktok',
  'youtube',
] as const;

export async function storeSettings(db: PrismaClient): Promise<StoreSettings> {
  const row = await db.storeSettings.findUnique({ where: { id: 1 } });
  return Object.fromEntries(SETTINGS_FIELDS.map((k) => [k, row?.[k] ?? null])) as StoreSettings;
}

export async function saveStoreSettings(db: PrismaClient, input: StoreSettings): Promise<StoreSettings> {
  await db.storeSettings.upsert({ where: { id: 1 }, create: { id: 1, ...input }, update: input });
  return storeSettings(db);
}

/** What the store shows: its details, and the help pages that are published (in footer order). */
export async function storeContent(db: PrismaClient): Promise<StoreContent> {
  const [settings, published] = await Promise.all([
    storeSettings(db),
    db.helpPage.findMany({ where: { isPublished: true }, select: { slug: true, title: true } }),
  ]);
  const titles = new Map(published.map((p) => [p.slug, p.title]));
  return {
    settings,
    pages: HELP_PAGES.filter((p) => titles.has(p.slug)).map((p) => ({ slug: p.slug, title: titles.get(p.slug)! })),
  };
}

/** A published help page, or null (unknown, or not published). */
export async function publishedPage(db: PrismaClient, slug: string): Promise<HelpPage | null> {
  if (!helpPageOf(slug)) return null;
  const page = await db.helpPage.findFirst({ where: { slug, isPublished: true } });
  return (
    page && { slug: slug as HelpSlug, title: page.title, body: page.body, updatedAt: page.updatedAt.toISOString() }
  );
}

/** Every page the store has a place for, written or not, for the admin. */
export async function helpPagesForStaff(db: PrismaClient) {
  const saved = new Map((await db.helpPage.findMany()).map((p) => [p.slug, p]));
  return HELP_PAGES.map((p) => {
    const page = saved.get(p.slug);
    return {
      slug: p.slug,
      title: page?.title ?? p.title,
      body: page?.body ?? '',
      isPublished: page?.isPublished ?? false,
      updatedAt: page?.updatedAt.toISOString() ?? null,
    };
  });
}

export async function saveHelpPage(db: PrismaClient, slug: string, input: HelpPageInput) {
  if (!helpPageOf(slug)) throw NOT_FOUND();
  await db.helpPage.upsert({ where: { slug }, create: { slug, ...input }, update: input });
  return (await helpPagesForStaff(db)).find((p) => p.slug === slug)!;
}

const REQUESTS_PER_PHONE_HOUR = 5;
const REQUESTS_PER_ADDRESS_HOUR = 20;
const HOUR = 60 * 60 * 1000;

/** A book a customer asked for. A few an hour per phone and per address, so the form can't be used to flood staff. */
export async function takeBookRequest(db: PrismaClient, input: BookRequest, clientIp: string) {
  const [byPhone, byAddress] = await Promise.all([
    countAttempt(db, `request:phone:${input.phone}`, HOUR),
    countAttempt(db, `request:ip:${clientIp}`, HOUR),
  ]);
  if (byPhone > REQUESTS_PER_PHONE_HOUR || byAddress > REQUESTS_PER_ADDRESS_HOUR) {
    throw new ApiProblem(
      429,
      'TOO_MANY_REQUESTS',
      'Several requests have come from you in the last hour. Message us on WhatsApp and we’ll help.',
    );
  }
  await db.bookRequest.create({ data: { ...input, clientIp } });
}

const REQUEST_STATUSES = ['NEW', 'FOUND', 'UNAVAILABLE'] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

/** Requests for staff, newest first (100 at most), and how many are in each state. */
export async function bookRequests(db: PrismaClient, status?: RequestStatus) {
  const [items, grouped] = await Promise.all([
    db.bookRequest.findMany({
      where: status ? { status } : {},
      orderBy: { createdAt: 'desc' },
      take: 100,
      omit: { clientIp: true },
    }),
    db.bookRequest.groupBy({ by: ['status'], _count: true }),
  ]);
  const counts = Object.fromEntries(REQUEST_STATUSES.map((s) => [s, 0])) as Record<RequestStatus, number>;
  for (const g of grouped) counts[g.status] = g._count;
  return {
    items: items.map((r) => ({ ...r, createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString() })),
    counts,
  };
}

export async function updateBookRequest(
  db: PrismaClient,
  id: string,
  change: { status: RequestStatus; staffNote: string | null },
) {
  const found = await db.bookRequest.count({ where: { id } });
  if (!found) throw new ApiProblem(404, 'NOT_FOUND', 'Request not found');
  const r = await db.bookRequest.update({ where: { id }, data: change, omit: { clientIp: true } });
  return { ...r, createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString() };
}

export { REQUEST_STATUSES };
