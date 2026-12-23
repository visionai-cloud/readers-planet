import { Prisma, type PrismaClient } from '@rp/db';
import {
  LOW_RATING,
  REVIEWS_PAGE_SIZE,
  reviewerName,
  type AdminReview,
  type AdminReviewList,
  type AdminReviewsQuery,
  type MyReview,
  type PublicReview,
  type ReviewEligibility,
  type ReviewInput,
  type ReviewsQuery,
  type ReviewSummary,
  type ReviewView,
  type WorkReviews,
} from '@rp/shared/reviews';
import { visibleWork } from '../catalog/visibility';
import { ApiProblem } from '../errors';

// Customers' reviews of the books they bought and received. Only a customer with a delivered order for the book can
// write one (one per book, all editions); staff check each before it shows on the store, and every change sends it back
// to be checked. The store shows the reviewer's first name, the order's city and the edition they bought.

const ADMIN_PAGE_SIZE = 20;

/** A day as Pakistan has it (UTC+5, no daylight saving), as YYYY-MM-DD. */
const pakistanDay = (d: Date) => new Date(d.getTime() + 5 * 60 * 60 * 1000).toISOString().slice(0, 10);

/** An order that reached the customer: delivered (or completed), and not cancelled or sent back. */
const REACHED_THEM: Prisma.OrderWhereInput = {
  OR: [{ fulfilmentStatus: 'DELIVERED' }, { status: 'COMPLETED' }],
  NOT: [{ status: 'CANCELLED' }, { fulfilmentStatus: 'RETURNED_TO_ORIGIN' }],
};

const notFound = () => new ApiProblem(404, 'NOT_FOUND', 'Book not found');

/** A book the store shows, by its address; null when there is none (or it is hidden). */
async function storeWork(db: PrismaClient, slug: string, visibleCategoryIds: string[]) {
  const [work] = await db.$queryRaw<{ id: string; slug: string; title: string }[]>`
    SELECT w.id, w.slug, w.title FROM "Work" w WHERE w.slug = ${slug} AND ${visibleWork('w', visibleCategoryIds)}`;
  return work ?? null;
}

const REVIEW_SELECT = {
  id: true,
  rating: true,
  title: true,
  body: true,
  status: true,
  reply: true,
  createdAt: true,
  edition: { select: { format: true, languageCode: true } },
  order: { select: { id: true, number: true, customerName: true, shipCity: true } },
  work: { select: { id: true, slug: true, title: true } },
} satisfies Prisma.ReviewSelect;
type ReviewRow = Prisma.ReviewGetPayload<{ select: typeof REVIEW_SELECT }>;

const toMine = (r: ReviewRow): MyReview => ({
  work: { slug: r.work.slug, title: r.work.title },
  rating: r.rating,
  title: r.title,
  body: r.body,
  status: r.status,
  date: pakistanDay(r.createdAt),
  reply: r.reply,
});

const toAdmin = (r: ReviewRow): AdminReview => ({
  id: r.id,
  rating: r.rating,
  title: r.title,
  body: r.body,
  status: r.status,
  reply: r.reply,
  date: pakistanDay(r.createdAt),
  work: r.work,
  edition: r.edition,
  customer: { name: r.order.customerName, city: r.order.shipCity },
  order: { id: r.order.id, number: r.order.number },
});

/** How many published reviews give each number of stars, and their average to one decimal place. */
export function summarise(counts: { rating: number; n: number }[]): ReviewSummary {
  const stars: ReviewSummary['stars'] = [0, 0, 0, 0, 0];
  let total = 0;
  let sum = 0;
  for (const { rating, n } of counts) {
    stars[5 - rating] = n;
    total += n;
    sum += rating * n;
  }
  return { count: total, average: total ? Math.round((sum / total) * 10) / 10 : null, stars };
}

const SORTS: Record<ReviewsQuery['sort'], Prisma.ReviewOrderByWithRelationInput[]> = {
  newest: [{ createdAt: 'desc' }, { id: 'desc' }],
  highest: [{ rating: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
  lowest: [{ rating: 'asc' }, { createdAt: 'desc' }, { id: 'desc' }],
};

/** A book's published reviews, a page at a time, with how many give each number of stars. Null for no such book. */
export async function workReviews(
  db: PrismaClient,
  slug: string,
  visibleCategoryIds: string[],
  q: ReviewsQuery,
): Promise<WorkReviews | null> {
  const work = await storeWork(db, slug, visibleCategoryIds);
  if (!work) return null;
  const where = { workId: work.id, status: 'PUBLISHED' as const };
  const [groups, rows] = await Promise.all([
    db.review.groupBy({ by: ['rating'], where, _count: { _all: true } }),
    db.review.findMany({
      where,
      orderBy: SORTS[q.sort],
      skip: (q.page - 1) * REVIEWS_PAGE_SIZE,
      take: REVIEWS_PAGE_SIZE,
      select: REVIEW_SELECT,
    }),
  ]);
  const summary = summarise(groups.map((g) => ({ rating: g.rating, n: g._count._all })));
  const items: PublicReview[] = rows.map((r) => ({
    id: r.id,
    rating: r.rating,
    title: r.title,
    body: r.body,
    name: reviewerName(r.order.customerName),
    city: r.order.shipCity,
    edition: r.edition,
    date: pakistanDay(r.createdAt),
    reply: r.reply,
  }));
  return { summary, items, sort: q.sort, page: q.page, pageCount: Math.ceil(summary.count / REVIEWS_PAGE_SIZE) };
}

/** The customer's latest delivered order with the book in it, and the edition from it; null when there is none. */
async function deliveredCopy(db: PrismaClient, userId: string, workId: string) {
  const item = await db.orderItem.findFirst({
    where: { edition: { workId }, order: { userId, ...REACHED_THEM } },
    orderBy: { order: { placedAt: 'desc' } },
    select: { orderId: true, editionId: true },
  });
  return item?.editionId ? { orderId: item.orderId, editionId: item.editionId } : null;
}

/** Whether the customer can review the book (and why not), and their review of it if they wrote one. */
export async function reviewEligibility(
  db: PrismaClient,
  userId: string,
  slug: string,
  visibleCategoryIds: string[],
): Promise<ReviewEligibility> {
  const work = await storeWork(db, slug, visibleCategoryIds);
  if (!work) throw notFound();
  const [copy, review] = await Promise.all([
    deliveredCopy(db, userId, work.id),
    db.review.findUnique({ where: { userId_workId: { userId, workId: work.id } }, select: REVIEW_SELECT }),
  ]);
  let problem: ReviewEligibility['problem'] = null;
  if (!copy) {
    const ordered = await db.orderItem.count({
      where: { edition: { workId: work.id }, order: { userId, NOT: { status: 'CANCELLED' } } },
    });
    problem = ordered ? 'NOT_DELIVERED' : 'NOT_BOUGHT';
  }
  return { work: { slug: work.slug, title: work.title }, problem, review: review ? toMine(review) : null };
}

/**
 * Writes or rewrites the customer's review of a book that reached them. It waits for staff to check it again, and a
 * reply to what it said before goes.
 */
export async function saveReview(
  db: PrismaClient,
  userId: string,
  slug: string,
  input: ReviewInput,
  visibleCategoryIds: string[],
): Promise<MyReview> {
  const work = await storeWork(db, slug, visibleCategoryIds);
  if (!work) throw notFound();
  const copy = await deliveredCopy(db, userId, work.id);
  if (!copy) {
    throw new ApiProblem(
      403,
      'NOT_A_BUYER',
      'Only customers who bought this book can review it, once it has reached them.',
    );
  }
  const text = { rating: input.rating, title: input.title ?? null, body: input.body ?? null };
  const review = await db.review.upsert({
    where: { userId_workId: { userId, workId: work.id } },
    create: { ...text, workId: work.id, userId, ...copy },
    update: { ...text, ...copy, status: 'PENDING', reply: null, repliedAt: null, moderatedAt: null },
    select: REVIEW_SELECT,
  });
  return toMine(review);
}

/** The customer's reviews, newest first, whatever their state. */
export async function myReviews(db: PrismaClient, userId: string): Promise<MyReview[]> {
  const rows = await db.review.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 200,
    select: REVIEW_SELECT,
  });
  return rows.map(toMine);
}

const VIEWS: Record<ReviewView, { where: Prisma.ReviewWhereInput; orderBy: Prisma.ReviewOrderByWithRelationInput[] }> =
  {
    // Oldest first: the one waiting longest is checked first.
    pending: { where: { status: 'PENDING' }, orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }] },
    low: {
      where: { status: 'PUBLISHED', rating: { lte: LOW_RATING }, reply: null },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    },
    published: { where: { status: 'PUBLISHED' }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] },
    rejected: { where: { status: 'REJECTED' }, orderBy: [{ moderatedAt: 'desc' }, { id: 'desc' }] },
  };

/** One of the admin's lists, 20 a page, and how many reviews each list has. */
export async function listAdminReviews(db: PrismaClient, q: AdminReviewsQuery): Promise<AdminReviewList> {
  const view = VIEWS[q.view];
  const [rows, pending, low, published, rejected] = await Promise.all([
    db.review.findMany({
      where: view.where,
      orderBy: view.orderBy,
      skip: (q.page - 1) * ADMIN_PAGE_SIZE,
      take: ADMIN_PAGE_SIZE,
      select: REVIEW_SELECT,
    }),
    db.review.count({ where: VIEWS.pending.where }),
    db.review.count({ where: VIEWS.low.where }),
    db.review.count({ where: VIEWS.published.where }),
    db.review.count({ where: VIEWS.rejected.where }),
  ]);
  const counts = { pending, low, published, rejected };
  const total = counts[q.view];
  return {
    items: rows.map(toAdmin),
    total,
    page: q.page,
    pageCount: Math.ceil(total / ADMIN_PAGE_SIZE),
    counts,
  };
}

async function change(db: PrismaClient, id: string, data: Prisma.ReviewUpdateInput): Promise<AdminReview> {
  try {
    return toAdmin(await db.review.update({ where: { id }, data, select: REVIEW_SELECT }));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      throw new ApiProblem(404, 'NOT_FOUND', 'Review not found');
    }
    throw error;
  }
}

/** Shows a review on the store, or keeps it off. */
export const moderateReview = (db: PrismaClient, id: string, status: 'PUBLISHED' | 'REJECTED') =>
  change(db, id, { status, moderatedAt: new Date() });

/** The shop's reply under a review; null takes it away. */
export const replyToReview = (db: PrismaClient, id: string, reply: string | null) =>
  change(db, id, { reply, repliedAt: reply ? new Date() : null });

/** Reviews waiting to be checked, for the admin's sidebar. */
export const reviewsToCheck = (db: PrismaClient) => db.review.count({ where: VIEWS.pending.where });
