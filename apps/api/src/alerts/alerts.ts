import type { Prisma, PrismaClient } from '@rp/db';
import type {
  AccountAlert,
  AdminAlerts,
  AlertChannel,
  AlertGroup,
  AlertInput,
  AlertKind,
  AlertRecipient,
} from '@rp/shared/alerts';
import type { BookFormat } from '@rp/shared/catalog';
import { hasAuthorPage } from '../catalog/contributors';
import { visibleWork } from '../catalog/visibility';
import { ApiProblem } from '../errors';

// Customers' alerts: tell me when this edition is back in stock, when it costs less, or when the author has a new book.
// No message is sent automatically yet: the admin lists the alerts whose moment has come, with a prepared WhatsApp
// message or email for each customer, and staff mark them told. Back in stock and price drop are done then; following
// an author carries on, for the books after that.

/** A day as Pakistan has it (UTC+5, no daylight saving), as YYYY-MM-DD. */
const pakistanDay = (d: Date) => new Date(d.getTime() + 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
const notFound = (what: string) => new ApiProblem(404, 'NOT_FOUND', `${what} not found`);

const ACCOUNT_SELECT = {
  id: true,
  kind: true,
  channel: true,
  belowPaisa: true,
  createdAt: true,
  notifiedAt: true,
  edition: { select: { id: true, format: true, languageCode: true, work: { select: { slug: true, title: true } } } },
  contributor: { select: { slug: true, name: true } },
} satisfies Prisma.AlertSelect;
type AccountRow = Prisma.AlertGetPayload<{ select: typeof ACCOUNT_SELECT }>;

const toAccount = (a: AccountRow): AccountAlert => ({
  id: a.id,
  kind: a.kind,
  channel: a.channel,
  book: a.edition
    ? {
        slug: a.edition.work.slug,
        title: a.edition.work.title,
        edition: { id: a.edition.id, format: a.edition.format, languageCode: a.edition.languageCode },
      }
    : null,
  author: a.contributor,
  belowPaisa: a.belowPaisa,
  createdAt: a.createdAt.toISOString(),
  notifiedAt: a.notifiedAt?.toISOString() ?? null,
});

/** The customer's alerts, newest first. */
export async function listAlerts(db: PrismaClient, userId: string): Promise<AccountAlert[]> {
  const rows = await db.alert.findMany({
    where: { userId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 200,
    select: ACCOUNT_SELECT,
  });
  return rows.map(toAccount);
}

/** An edition the store shows (with its book): its stock and prices; null otherwise. */
async function storeEdition(db: PrismaClient, editionId: string, visibleCategoryIds: string[]) {
  const [row] = await db.$queryRaw<
    { id: string; stockQty: number; pricePaisa: number; salePricePaisa: number | null }[]
  >`
    SELECT e.id, e."stockQty", e."pricePaisa", e."salePricePaisa" FROM "Edition" e JOIN "Work" w ON w.id = e."workId"
    WHERE e.id = ${editionId}::uuid AND e."isActive" AND ${visibleWork('w', visibleCategoryIds)}`;
  return row ?? null;
}

/**
 * Sets an alert (asking again is no change, or switches it back on from today). They're told by WhatsApp when their
 * account has a number, else by email.
 */
export async function createAlert(
  db: PrismaClient,
  userId: string,
  input: AlertInput,
  visibleCategoryIds: string[],
): Promise<AccountAlert> {
  const { phone } = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { phone: true } });
  const channel: AlertChannel = phone ? 'WHATSAPP' : 'EMAIL';
  if (input.kind === 'NEW_BOOKS') {
    const author = await db.contributor.findUnique({ where: { slug: input.authorSlug }, select: { id: true } });
    if (!author || !(await hasAuthorPage(db, input.authorSlug, visibleCategoryIds))) throw notFound('Author');
    const where = { userId_kind_contributorId: { userId, kind: 'NEW_BOOKS' as const, contributorId: author.id } };
    return toAccount(
      await db.alert.upsert({
        where,
        create: { userId, kind: 'NEW_BOOKS', contributorId: author.id, channel },
        update: { channel },
        select: ACCOUNT_SELECT,
      }),
    );
  }
  const edition = await storeEdition(db, input.editionId, visibleCategoryIds);
  if (!edition) throw notFound('Book');
  if (input.kind === 'BACK_IN_STOCK' && edition.stockQty > 0) {
    throw new ApiProblem(409, 'IN_STOCK', 'It’s in stock now: you can order it.');
  }
  const belowPaisa = input.kind === 'PRICE_DROP' ? (edition.salePricePaisa ?? edition.pricePaisa) : null;
  return toAccount(
    await db.alert.upsert({
      where: { userId_kind_editionId: { userId, kind: input.kind, editionId: edition.id } },
      create: { userId, kind: input.kind, editionId: edition.id, belowPaisa, channel },
      // Asked again: on again, from today (a price drop from today's price).
      update: { belowPaisa, channel, notifiedAt: null },
      select: ACCOUNT_SELECT,
    }),
  );
}

/** Stops one of the customer's alerts. */
export async function deleteAlert(db: PrismaClient, userId: string, id: string): Promise<void> {
  const { count } = await db.alert.deleteMany({ where: { id, userId } });
  if (!count) throw notFound('Alert');
}

/** An alert not yet done, with what deciding whether its moment has come needs. */
export interface OpenAlert {
  id: string;
  kind: AlertKind;
  channel: AlertChannel;
  belowPaisa: number | null;
  createdAt: Date;
  notifiedAt: Date | null;
  user: { name: string; phone: string | null; email: string | null };
  edition: {
    id: string;
    format: BookFormat;
    languageCode: string;
    isActive: boolean;
    stockQty: number;
    pricePaisa: number;
    salePricePaisa: number | null;
    workId: string;
    work: { slug: string; title: string };
  } | null;
  contributor: { id: string; slug: string; name: string } | null;
}

/** A visible book by an author, for new-books alerts. */
export interface AuthoredBook {
  contributorId: string;
  slug: string;
  title: string;
  createdAt: Date;
}

/**
 * Which open alerts have come due, grouped by what happened, the customers waiting longest first: an edition the store
 * shows with copies again (back in stock), costing less than when they asked (price drop), or visible books by the
 * author added since they asked or were last told (new books). The rest are still waiting.
 */
export function planAlerts(open: OpenAlert[], visibleWorkIds: Set<string>, authored: AuthoredBook[]): AdminAlerts {
  const groups = new Map<string, AlertGroup>();
  let due = 0;
  for (const a of open) {
    const e = a.edition;
    const shown = !!e && e.isActive && visibleWorkIds.has(e.workId);
    const price = e ? (e.salePricePaisa ?? e.pricePaisa) : 0;
    const after = a.notifiedAt ?? a.createdAt;
    const newBooks =
      a.kind === 'NEW_BOOKS' && a.contributor
        ? authored
            .filter((b) => b.contributorId === a.contributor!.id && b.createdAt > after)
            .sort((x, y) => y.createdAt.getTime() - x.createdAt.getTime())
            .map((b) => ({ slug: b.slug, title: b.title }))
        : [];
    const isDue =
      a.kind === 'BACK_IN_STOCK'
        ? shown && e!.stockQty > 0
        : a.kind === 'PRICE_DROP'
          ? shown && a.belowPaisa != null && price < a.belowPaisa
          : newBooks.length > 0;
    if (!isDue) continue;
    due++;
    const key = `${a.kind}:${e?.id ?? a.contributor?.id}`;
    const group = groups.get(key) ?? {
      kind: a.kind,
      book: e
        ? {
            slug: e.work.slug,
            title: e.work.title,
            edition: { id: e.id, format: e.format, languageCode: e.languageCode },
            pricePaisa: price,
          }
        : null,
      author: a.contributor ? { slug: a.contributor.slug, name: a.contributor.name } : null,
      recipients: [],
    };
    const recipient: AlertRecipient = {
      alertId: a.id,
      name: a.user.name,
      phone: a.user.phone,
      email: a.user.email,
      channel: a.channel,
      since: pakistanDay(after),
      newBooks,
    };
    group.recipients.push(recipient);
    groups.set(key, group);
  }
  // The group whose first customer has waited longest comes first (open alerts come oldest first).
  return { groups: [...groups.values()], due, waiting: open.length - due };
}

/** What to send now, for the admin; and how many alerts are still waiting. */
export async function adminAlerts(db: PrismaClient, visibleCategoryIds: string[]): Promise<AdminAlerts> {
  const open = await db.alert.findMany({
    where: { OR: [{ kind: { in: ['BACK_IN_STOCK', 'PRICE_DROP'] }, notifiedAt: null }, { kind: 'NEW_BOOKS' }] },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      kind: true,
      channel: true,
      belowPaisa: true,
      createdAt: true,
      notifiedAt: true,
      user: { select: { name: true, phone: true, email: true } },
      edition: {
        select: {
          id: true,
          format: true,
          languageCode: true,
          isActive: true,
          stockQty: true,
          pricePaisa: true,
          salePricePaisa: true,
          workId: true,
          work: { select: { slug: true, title: true } },
        },
      },
      contributor: { select: { id: true, slug: true, name: true } },
    },
  });
  const workIds = [...new Set(open.flatMap((a) => (a.edition ? [a.edition.workId] : [])))];
  const authorIds = [...new Set(open.flatMap((a) => (a.contributor ? [a.contributor.id] : [])))];
  const [visible, authored] = await Promise.all([
    workIds.length
      ? db.$queryRaw<{ id: string }[]>`
          SELECT w.id FROM "Work" w WHERE w.id = ANY(${workIds}::uuid[]) AND ${visibleWork('w', visibleCategoryIds)}`
      : [],
    authorIds.length
      ? db.$queryRaw<AuthoredBook[]>`
          SELECT DISTINCT wc."contributorId", w.slug, w.title, w."createdAt"
          FROM "Work" w JOIN "WorkContributor" wc ON wc."workId" = w.id
          WHERE wc.role = 'AUTHOR' AND wc."contributorId" = ANY(${authorIds}::uuid[])
            AND ${visibleWork('w', visibleCategoryIds)}`
      : [],
  ]);
  return planAlerts(open, new Set(visible.map((w) => w.id)), authored);
}

/** Marks alerts as told, now. */
export async function markNotified(db: PrismaClient, ids: string[]): Promise<{ notified: number }> {
  const { count } = await db.alert.updateMany({ where: { id: { in: ids } }, data: { notifiedAt: new Date() } });
  return { notified: count };
}
