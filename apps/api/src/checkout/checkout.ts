import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import {
  Prisma,
  type FulfilmentStatus,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
  type PrismaClient,
} from '@rp/db';
import { availabilityOf, effectivePrice } from '@rp/shared/catalog';
import { formatPKR } from '@rp/shared';
import {
  cityKey,
  DEFAULT_BOOK_WEIGHT_GRAMS,
  firstName,
  deliveryFee,
  maskedPhone,
  mustPayFirst,
  prepayRequired,
  zoneFor,
  type CheckoutQuote,
  type CustomerOrder,
  type OrderProgress,
  type OrderCover,
  type TrackedOrder,
  type OrderRequest,
  type PlacedOrder,
  type QuoteDelivery,
  type QuoteLine,
  type QuoteCode,
  type QuoteRequest,
} from '@rp/shared/checkout';
import { editionLabel } from '@rp/shared/edition';
import { payDeadline } from '@rp/shared/payments';
import { ApiProblem } from '../errors';
import { applyCoupon, lockCoupon, usedByNumber } from '../orders/coupons';
import { activeBankAccounts } from '../payments/payments';
import type { VisibleCategory } from '../catalog/categories';

// The cart priced now, and orders placed from it. Prices, stock and delivery always come from the database: the
// browser's cart only says which editions and how many, so a stale cart can never undercharge.

type Db = PrismaClient | Prisma.TransactionClient;

const LINES_PROBLEM = 'Some books in your cart can’t be ordered as they are.';
/**
 * Orders one phone number, and one address, may place in an hour: cash on delivery invites fake orders. The address
 * limit is generous: mobile networks put many customers behind one address.
 */
const ORDERS_PER_PHONE_HOUR = 5;
const ORDERS_PER_ADDRESS_HOUR = 30;

async function zones(db: Db) {
  return db.shippingZone.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] });
}

/**
 * The cart as it can be ordered now. Each line says why it can't be (no longer sold, out of stock, too many) and is
 * then left out of the totals. Delivery is priced by weight once the city is known (free from the zone's threshold on
 * the books' prices, before any discount). A discount code says what it takes off, or why it doesn't apply (its uses
 * per customer are checked when the order is placed). Gift wrap, while staff offer it, adds its fee when asked for.
 */
export async function quoteCart(
  db: Db,
  visible: VisibleCategory[],
  req: QuoteRequest,
): Promise<CheckoutQuote & { couponId: string | null }> {
  const visibleIds = new Set(visible.map((c) => c.id));
  const pathOf = new Map(visible.map((c) => [c.id, c.path]));
  const [editions, allZones, settings] = await Promise.all([
    db.edition.findMany({
      where: { id: { in: req.items.map((i) => i.editionId) } },
      include: {
        work: {
          select: {
            slug: true,
            title: true,
            titleUr: true,
            isActive: true,
            categories: { select: { categoryId: true } },
            contributors: {
              where: { role: 'AUTHOR' },
              orderBy: { position: 'asc' },
              select: { contributor: { select: { name: true } } },
            },
          },
        },
      },
    }),
    zones(db),
    db.storeSettings.findUnique({ where: { id: 1 }, select: { giftWrapPaisa: true } }),
  ]);
  const byId = new Map(editions.map((e) => [e.id, e]));

  let subtotal = 0;
  let grams = 0;
  let lineProblem = false;
  const lines: QuoteLine[] = [];
  // The books that can be ordered, for a discount code limited to a category.
  const orderable: { linePaisa: number; categoryPaths: string[] }[] = [];
  const removed: string[] = [];
  for (const item of req.items) {
    const e = byId.get(item.editionId);
    const sold = !!e && e.isActive && e.work.isActive && e.work.categories.some((c) => visibleIds.has(c.categoryId));
    if (!e || !sold) {
      // Not sold (any more): nothing about it is shown, the cart drops it.
      removed.push(item.editionId);
      lineProblem = true;
      continue;
    }
    const availability = availabilityOf(e);
    const price = effectivePrice(e);
    // Kept in stock or out of print: only the copies there are. Ordered in or pre-order: no limit.
    const maxQuantity = e.supply === 'STOCKED' || e.supply === 'OUT_OF_PRINT' ? e.stockQty : null;
    const problemCode = !availability.canBuy
      ? ('OUT_OF_STOCK' as const)
      : maxQuantity != null && item.quantity > maxQuantity
        ? ('TOO_MANY' as const)
        : null;
    const problem =
      problemCode === 'OUT_OF_STOCK' ? 'Out of stock' : problemCode === 'TOO_MANY' ? `Only ${maxQuantity} left` : null;
    if (problem) lineProblem = true;
    else {
      subtotal += price.pricePaisa * item.quantity;
      grams += (e.weightGrams ?? DEFAULT_BOOK_WEIGHT_GRAMS) * item.quantity;
      orderable.push({
        linePaisa: price.pricePaisa * item.quantity,
        categoryPaths: e.work.categories.flatMap((c) => pathOf.get(c.categoryId) ?? []),
      });
    }
    lines.push({
      editionId: e.id,
      slug: e.work.slug,
      title: e.titleAsPrinted,
      titleUr: e.titleAsPrintedUr ?? e.work.titleUr,
      authors: e.work.contributors.map((c) => c.contributor.name),
      format: e.format,
      languageCode: e.languageCode,
      coverPath: e.coverPath,
      unitPricePaisa: price.pricePaisa,
      wasPaisa: price.wasPaisa ?? null,
      quantity: item.quantity,
      availability,
      maxQuantity,
      problem,
      problemCode,
    });
  }

  const problems = lineProblem ? [LINES_PROBLEM] : [];
  let delivery: QuoteDelivery | null = null;
  const cityInput = req.city?.trim() ?? '';
  const zone = cityInput ? zoneFor(allZones, cityInput) : null;
  if (cityInput && !zone) problems.push(`We don’t deliver to ${cityInput} yet.`);
  if (zone) {
    const city = zone.cities.find((c) => cityKey(c) === cityKey(cityInput)) ?? cityInput.replace(/\s+/g, ' ');
    delivery = {
      city,
      feePaisa: deliveryFee(zone, grams, subtotal),
      freeOverPaisa: zone.freeOverPaisa,
      codAllowed: zone.codAllowed,
      etaMinDays: zone.etaMinDays,
      etaMaxDays: zone.etaMaxDays,
    };
  }
  const thresholds = allZones.flatMap((z) => (z.freeOverPaisa == null ? [] : [z.freeOverPaisa]));
  const applied = req.code
    ? await applyCoupon(db, req.code, { lines: orderable, deliveryPaisa: delivery?.feePaisa ?? null })
    : null;
  const { couponId = null, ...code } = applied ?? {};
  // Offered while staff have set a fee (0: free); in the total only when asked for. Never discounted.
  const fee = settings?.giftWrapPaisa ?? null;
  const giftWrap = fee == null ? null : { feePaisa: fee, chosen: req.giftWrap };
  return {
    lines,
    removed,
    subtotalPaisa: subtotal,
    delivery,
    code: applied && (code as QuoteCode),
    couponId,
    giftWrap,
    totalPaisa:
      subtotal + (delivery?.feePaisa ?? 0) + (giftWrap?.chosen ? giftWrap.feePaisa : 0) - (applied?.discountPaisa ?? 0),
    problems,
    cities: [...new Set(allZones.flatMap((z) => z.cities))],
    freeOverPaisa: zone ? zone.freeOverPaisa : thresholds.length ? Math.min(...thresholds) : null,
  };
}

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
/**
 * The order link's secret, from the checkout's id and the server's secret: the same checkout always gets the same
 * link (a repeated submit returns a link that works), and only the server can make one.
 */
export const linkToken = (secret: string, checkoutId: string) =>
  createHmac('sha256', secret).update(`order-link:${checkoutId}`).digest('base64url').slice(0, 32);

/**
 * Places an order from the cart, priced and checked again inside one transaction. Cash on delivery only where the
 * city's zone takes it and the number needn't pay first (`prepayRequired`: two parcels came back, or staff's
 * choice). Stock is held at
 * once, rows locked in id order (so two orders can't deadlock): a book kept in stock (or out of print) must have every
 * copy asked for; one ordered in or on pre-order takes what is on the shelf and orders the rest. Each line records
 * the copies it took. The same checkout sent again returns its order, unless the cart or number changed. A signed-in
 * customer's order is theirs (`userId`): it shows in their account.
 */
export async function placeOrder(
  db: PrismaClient,
  visible: VisibleCategory[],
  req: OrderRequest,
  { clientIp, secret, userId = null }: { clientIp: string; secret: string; userId?: string | null },
): Promise<{ created: boolean; order: PlacedOrder }> {
  const token = linkToken(secret, req.checkoutId);
  const placedBefore = async () => {
    const existing = await db.order.findUnique({
      where: { checkoutId: req.checkoutId },
      select: { number: true, phone: true, giftWrap: true, items: { select: { editionId: true, quantity: true } } },
    });
    if (!existing) return null;
    const asked = new Map(req.items.map((i) => [i.editionId, i.quantity]));
    const same =
      existing.phone === req.phone &&
      existing.giftWrap === req.giftWrap &&
      existing.items.length === asked.size &&
      existing.items.every((i) => asked.get(i.editionId) === i.quantity);
    if (!same) {
      throw new ApiProblem(
        409,
        'CHECKOUT_USED',
        `This checkout was already placed as order RP-${existing.number}. Reload the page to place another order.`,
      );
    }
    return { created: false, order: { number: existing.number, token } };
  };
  const earlier = await placedBefore();
  if (earlier) return earlier;

  try {
    const number = await db.$transaction(
      async (tx) => {
        // One order at a time per number, so its limit holds however many requests arrive at once. The address limit
        // is a looser count (no lock): many customers can share an address, and they shouldn't wait on each other.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`order-phone:${req.phone}`}))`;
        const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
        const [byPhone, byAddress] = await Promise.all([
          tx.order.count({ where: { phone: req.phone, placedAt: { gt: hourAgo } } }),
          tx.order.count({ where: { clientIp, placedAt: { gt: hourAgo } } }),
        ]);
        if (byPhone >= ORDERS_PER_PHONE_HOUR || byAddress >= ORDERS_PER_ADDRESS_HOUR) {
          throw new ApiProblem(
            429,
            'TOO_MANY_ORDERS',
            'Several orders have come from you in the last hour. Message us on WhatsApp and we’ll help.',
          );
        }

        // The code is held until the order is saved: two orders can't both take its last use.
        if (req.code) await lockCoupon(tx, req.code);
        const quote = await quoteCart(tx, visible, {
          items: req.items,
          city: req.city,
          code: req.code,
          giftWrap: req.giftWrap,
        });
        if (quote.problems.length) throw new ApiProblem(409, 'CART_CHANGED', quote.problems.join(' '));
        // Gift wrap asked for after the shop stopped offering it: said, not dropped quietly.
        if (req.giftWrap && !quote.giftWrap) {
          throw new ApiProblem(409, 'CART_CHANGED', 'Gift wrap isn’t offered now. Place the order without it.');
        }
        // A code that doesn't apply now (used up, ended): said, not dropped quietly.
        if (quote.code?.problem) throw new ApiProblem(409, 'CART_CHANGED', quote.code.problem);
        // A code that makes the order free leaves nothing to pay or collect: there is no payment to wait for, and the
        // order goes through as cash on delivery with nothing to collect, wherever it goes.
        const free = quote.totalPaisa === 0;
        const paymentMethod = free ? 'COD' : req.paymentMethod;
        // Asked only when the order depends on it.
        const bankTransfer = async () => (await tx.bankAccount.count({ where: { isActive: true } })) > 0;
        if (paymentMethod === 'COD' && !free && !quote.delivery!.codAllowed) {
          throw new ApiProblem(
            409,
            'CART_CHANGED',
            `Cash on delivery isn’t available in ${quote.delivery!.city} yet.` +
              ((await bankTransfer()) ? ' Pay by bank transfer instead.' : ''),
          );
        }
        if (paymentMethod === 'BANK_TRANSFER' && !(await bankTransfer())) {
          throw new ApiProblem(409, 'CART_CHANGED', 'Bank transfer isn’t available right now.');
        }
        if (req.expectedTotalPaisa != null && req.expectedTotalPaisa !== quote.totalPaisa) {
          throw new ApiProblem(
            409,
            'CART_CHANGED',
            `The total is now ${formatPKR(quote.totalPaisa)}. Check it, then place the order again.`,
          );
        }
        // This number has used the code as many times as it may. Asked once nothing above stops the order: a request
        // made to fail on purpose (a wrong total) mustn't tell anyone whether a number used a code.
        const usedUp = quote.couponId && (await usedByNumber(tx, quote.couponId, req.phone));
        if (usedUp) throw new ApiProblem(409, 'CART_CHANGED', usedUp);
        // Parcels to this number came back (refused at the door, not home), or staff put it on prepay: it pays first
        // (a free order has nothing to pay). Per number, as staff see customers (admin/customers.html), whoever is
        // signed in. Asked last, for the same reason: a failing request mustn't tell anyone whose parcels came back.
        if (paymentMethod === 'COD' && !free) {
          const [refused, choice] = await Promise.all([
            tx.order.count({ where: { phone: req.phone, fulfilmentStatus: 'RETURNED_TO_ORIGIN' } }),
            tx.prepayRule.findUnique({
              where: { phone: req.phone },
              select: { prepayOnly: true, refusedWhenSet: true },
            }),
          ]);
          if (prepayRequired(refused, choice)) {
            throw new ApiProblem(
              409,
              'PREPAY_REQUIRED',
              // Why, only when it is the parcels: a choice staff made is theirs to explain.
              `Cash on delivery isn’t available for this number${mustPayFirst(refused) ? ', as earlier parcels to it came back to us' : ''}. ` +
                ((await bankTransfer()) ? 'Pay by bank transfer instead.' : 'Message us on WhatsApp and we’ll help.'),
            );
          }
        }
        const taken = new Map<string, { stockTaken: number; isbn13: string | null }>();
        for (const line of [...quote.lines].sort((a, b) => a.editionId.localeCompare(b.editionId))) {
          // Locked until the order is saved: the copies counted here are the copies taken.
          const [row] = await tx.$queryRaw<{ stockQty: number; isbn13: string | null }[]>`
            SELECT "stockQty", "isbn13" FROM "Edition" WHERE id = ${line.editionId}::uuid FOR UPDATE`;
          const onShelf = row!.stockQty;
          if (line.maxQuantity != null && onShelf < line.quantity) {
            throw new ApiProblem(
              409,
              'CART_CHANGED',
              `Someone just bought the last copies of ${line.title}. Check your cart.`,
            );
          }
          const take = Math.min(line.quantity, onShelf);
          if (take > 0) {
            await tx.edition.update({ where: { id: line.editionId }, data: { stockQty: onShelf - take } });
          }
          taken.set(line.editionId, { stockTaken: take, isbn13: row!.isbn13 });
        }
        const order = await tx.order.create({
          data: {
            checkoutId: req.checkoutId,
            userId,
            accessTokenHash: sha256(token),
            clientIp,
            customerName: req.customerName,
            phone: req.phone,
            email: req.email,
            shipCity: quote.delivery!.city,
            shipArea: req.area,
            shipLine1: req.line1,
            shipLandmark: req.landmark,
            customerNote: req.note,
            paymentMethod,
            payBy: paymentMethod === 'BANK_TRANSFER' ? payDeadline(new Date()) : null,
            subtotalPaisa: quote.subtotalPaisa,
            shippingPaisa: quote.delivery!.feePaisa,
            giftWrap: req.giftWrap,
            giftWrapPaisa: req.giftWrap ? quote.giftWrap!.feePaisa : 0,
            discountPaisa: quote.code?.discountPaisa ?? 0,
            couponId: quote.couponId,
            totalPaisa: quote.totalPaisa,
            items: {
              create: quote.lines.map((l) => ({
                editionId: l.editionId,
                title: l.title,
                formatLabel: editionLabel(l.format, l.languageCode),
                isbn13: taken.get(l.editionId)!.isbn13,
                unitPricePaisa: l.unitPricePaisa,
                quantity: l.quantity,
                lineTotalPaisa: l.unitPricePaisa * l.quantity,
                stockTaken: taken.get(l.editionId)!.stockTaken,
              })),
            },
            events: {
              create: {
                type: 'placed',
                message:
                  `Order placed: ${free ? 'nothing to pay' : paymentMethod === 'COD' ? 'cash on delivery' : 'bank transfer'}` +
                  (quote.code ? ` · ${quote.code.code}, ${formatPKR(quote.code.discountPaisa)} off` : '') +
                  (req.giftWrap ? ' · gift wrap' : ''),
              },
            },
          },
          select: { number: true },
        });
        return order.number;
      },
      // Waiting on locked stock rows takes a moment when orders arrive together.
      { timeout: 15_000, maxWait: 5_000 },
    );
    return { created: true, order: { number, token } };
  } catch (error) {
    // The same checkout arrived twice at once: the other request placed it.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const placed = await placedBefore();
      if (placed) return placed;
    }
    throw error;
  }
}

const progressInclude = {
  shipments: { orderBy: { bookedAt: 'asc' as const }, take: 1 },
  // What the customer is told about payment: the latest rejected receipt, and whether the worker cancelled the
  // order for not being paid in time.
  events: {
    where: { type: { in: ['payment_rejected', 'expired'] } },
    orderBy: [{ createdAt: 'desc' as const }, { id: 'desc' as const }],
    select: { type: true, message: true },
  },
} satisfies Prisma.OrderInclude;

/** Where an order has got to, from its own times and its shipment. */
function progressOf(order: {
  status: OrderStatus;
  fulfilmentStatus: FulfilmentStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  placedAt: Date;
  payBy: Date | null;
  confirmedAt: Date | null;
  cancelledAt: Date | null;
  shipments: { courier: string; trackingNo: string | null; bookedAt: Date; deliveredAt: Date | null }[];
  events: { type: string }[];
}): OrderProgress {
  const shipment = order.shipments[0];
  const unpaidTransfer = order.paymentMethod === 'BANK_TRANSFER' && order.paymentStatus === 'UNPAID';
  return {
    payBy: unpaidTransfer && order.status === 'PENDING_CONFIRMATION' ? (order.payBy?.toISOString() ?? null) : null,
    // Cancelled by the worker: the transfer didn't arrive in time (staff cancel for their own reasons).
    notPaidInTime: order.status === 'CANCELLED' && order.events.some((e) => e.type === 'expired'),
    placedAt: order.placedAt.toISOString(),
    confirmedAt: order.confirmedAt?.toISOString() ?? null,
    shippedAt: shipment?.bookedAt.toISOString() ?? null,
    deliveredAt: shipment?.deliveredAt?.toISOString() ?? null,
    cancelledAt: order.cancelledAt?.toISOString() ?? null,
    returned: order.fulfilmentStatus === 'RETURNED_TO_ORIGIN',
    courier: shipment?.courier ?? null,
    trackingNo: shipment?.trackingNo ?? null,
  };
}

/** An order's books in the order they were added, each with what its cover is drawn from. */
const itemsWithCovers = {
  orderBy: { id: 'asc' },
  include: {
    edition: {
      select: {
        titleAsPrintedUr: true,
        coverPath: true,
        work: { select: { slug: true, title: true, titleUr: true } },
      },
    },
  },
} satisfies Prisma.Order$itemsArgs;

const coverOf = (edition: {
  titleAsPrintedUr: string | null;
  coverPath: string | null;
  work: { slug: string; title: string; titleUr: string | null };
}): OrderCover => ({
  slug: edition.work.slug,
  title: edition.work.title,
  titleUr: edition.titleAsPrintedUr ?? edition.work.titleUr,
  coverPath: edition.coverPath,
});

/** The order with this number, if it was placed with this phone; null otherwise (the same either way). */
export async function trackOrder(db: PrismaClient, number: number, phone: string): Promise<TrackedOrder | null> {
  if (!Number.isSafeInteger(number) || number < 1 || number > 2_147_483_647) return null;
  const order = await db.order.findUnique({
    where: { number },
    include: { items: itemsWithCovers, ...progressInclude },
  });
  if (!order || order.phone !== phone) return null;
  return {
    number: order.number,
    status: order.status,
    firstName: firstName(order.customerName),
    city: order.shipCity,
    area: order.shipArea,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    items: order.items.map((i) => ({
      title: i.title,
      formatLabel: i.formatLabel,
      quantity: i.quantity,
      cover: coverOf(i.edition),
    })),
    totalPaisa: order.totalPaisa,
    progress: progressOf(order),
  };
}

/** The order behind a customer's link (its number and secret), or null: the same answer for a wrong number or secret. */
export async function orderByLink(db: PrismaClient, number: number, token: string) {
  const order = await db.order.findUnique({ where: { number }, select: { id: true, accessTokenHash: true } });
  if (!order?.accessTokenHash) return null;
  const given = Buffer.from(sha256(token), 'hex');
  return timingSafeEqual(given, Buffer.from(order.accessTokenHash, 'hex')) ? order.id : null;
}

/** The order as its customer sees it. Callers check the link first (orderByLink). */
export async function customerOrder(db: PrismaClient, id: string): Promise<CustomerOrder> {
  const order = await db.order.findUniqueOrThrow({
    where: { id },
    include: {
      items: itemsWithCovers,
      ...progressInclude,
      payments: { where: { receiptPath: { not: null } }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] },
      coupon: { select: { code: true } },
    },
  });
  // The receipt waiting or accepted (at most one), else the newest rejected or replaced one. Not by time alone: a
  // receipt and the one it replaces can share a millisecond.
  const receipt = order.payments.find((p) => p.status !== 'FAILED') ?? order.payments[0];
  const rejection = order.events.find((e) => e.type === 'payment_rejected');
  // A rejection counts until a newer receipt is sent.
  const rejected = rejection && (!receipt || receipt.status === 'FAILED') ? rejection.message : null;
  const waitingForPayment = order.paymentMethod === 'BANK_TRANSFER' && order.paymentStatus !== 'PAID';
  return {
    number: order.number,
    status: order.status,
    placedAt: order.placedAt.toISOString(),
    customerName: order.customerName,
    inAccount: order.userId !== null,
    phone: maskedPhone(order.phone),
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    payment: {
      receiptSentAt: receipt && receipt.status !== 'FAILED' ? receipt.updatedAt.toISOString() : null,
      lastRejection: rejected,
    },
    bankAccounts: waitingForPayment && order.status !== 'CANCELLED' ? await activeBankAccounts(db) : [],
    address: { city: order.shipCity, area: order.shipArea, line1: order.shipLine1, landmark: order.shipLandmark },
    items: order.items.map((i) => ({
      title: i.title,
      formatLabel: i.formatLabel,
      quantity: i.quantity,
      unitPricePaisa: i.unitPricePaisa,
      lineTotalPaisa: i.lineTotalPaisa,
      cover: coverOf(i.edition),
    })),
    subtotalPaisa: order.subtotalPaisa,
    shippingPaisa: order.shippingPaisa,
    giftWrap: order.giftWrap,
    giftWrapPaisa: order.giftWrapPaisa,
    discountPaisa: order.discountPaisa,
    discountCode: order.coupon?.code ?? null,
    totalPaisa: order.totalPaisa,
    progress: progressOf(order),
  };
}
