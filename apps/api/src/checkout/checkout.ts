import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { Prisma, type PrismaClient } from '@rp/db';
import { availabilityOf, effectivePrice } from '@rp/shared/catalog';
import { formatPKR } from '@rp/shared';
import {
  cityKey,
  DEFAULT_BOOK_WEIGHT_GRAMS,
  deliveryFee,
  maskedPhone,
  zoneFor,
  type CheckoutQuote,
  type CustomerOrder,
  type OrderRequest,
  type PlacedOrder,
  type QuoteDelivery,
  type QuoteLine,
  type QuoteRequest,
} from '@rp/shared/checkout';
import { editionLabel } from '@rp/shared/edition';
import { ApiProblem } from '../errors';
import type { VisibleCategory } from '../catalog/categories';

// The cart priced now, and orders placed from it. Prices, stock and delivery always come from the database: the
// browser's cart only says which editions and how many, so a stale cart can never undercharge.

type Db = PrismaClient | Prisma.TransactionClient;

const LINES_PROBLEM = 'Some books in your cart can’t be ordered as they are.';
/** Orders one phone number, and one address, may place in an hour: cash on delivery invites fake orders. */
const ORDERS_PER_PHONE_HOUR = 5;
const ORDERS_PER_ADDRESS_HOUR = 10;

async function zones(db: Db) {
  return db.shippingZone.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] });
}

/**
 * The cart as it can be ordered now. Each line says why it can't be (no longer sold, out of stock, too many) and is
 * then left out of the totals. Delivery is priced by weight once the city is known.
 */
export async function quoteCart(db: Db, visible: VisibleCategory[], req: QuoteRequest): Promise<CheckoutQuote> {
  const visibleIds = new Set(visible.map((c) => c.id));
  const [editions, allZones] = await Promise.all([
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
  ]);
  const byId = new Map(editions.map((e) => [e.id, e]));

  let subtotal = 0;
  let grams = 0;
  let lineProblem = req.items.some((i) => !byId.has(i.editionId));
  const lines: QuoteLine[] = [];
  for (const item of req.items) {
    const e = byId.get(item.editionId);
    if (!e) continue; // Never existed: nothing to show.
    const sold = e.isActive && e.work.isActive && e.work.categories.some((c) => visibleIds.has(c.categoryId));
    const availability = availabilityOf(e);
    const price = effectivePrice(e);
    // Kept in stock or out of print: only the copies there are. Ordered in or pre-order: no limit.
    const maxQuantity = e.supply === 'STOCKED' || e.supply === 'OUT_OF_PRINT' ? e.stockQty : null;
    const problemCode = !sold
      ? ('UNAVAILABLE' as const)
      : !availability.canBuy
        ? ('OUT_OF_STOCK' as const)
        : maxQuantity != null && item.quantity > maxQuantity
          ? ('TOO_MANY' as const)
          : null;
    const problem =
      problemCode === 'UNAVAILABLE'
        ? 'No longer available'
        : problemCode === 'OUT_OF_STOCK'
          ? 'Out of stock'
          : problemCode === 'TOO_MANY'
            ? `Only ${maxQuantity} left`
            : null;
    if (problem) lineProblem = true;
    else {
      subtotal += price.pricePaisa * item.quantity;
      grams += (e.weightGrams ?? DEFAULT_BOOK_WEIGHT_GRAMS) * item.quantity;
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
    if (!zone.codAllowed) problems.push(`Cash on delivery isn’t available in ${city} yet.`);
  }
  const thresholds = allZones.flatMap((z) => (z.freeOverPaisa == null ? [] : [z.freeOverPaisa]));
  return {
    lines,
    subtotalPaisa: subtotal,
    delivery,
    totalPaisa: subtotal + (delivery?.feePaisa ?? 0),
    problems,
    cities: [...new Set(allZones.flatMap((z) => z.cities))],
    freeOverPaisa: zone ? zone.freeOverPaisa : thresholds.length ? Math.min(...thresholds) : null,
  };
}

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const newToken = () => randomBytes(24).toString('base64url');

/**
 * Places a cash-on-delivery order from the cart, priced and checked again inside one transaction. Stock is held at
 * once: a kept-in-stock edition must have every copy asked for, others give what they have and order the rest. The
 * same checkout submitted again returns the order it placed (with a new link secret, as the old one isn't stored).
 */
export async function placeOrder(
  db: PrismaClient,
  visible: VisibleCategory[],
  req: OrderRequest,
  clientIp: string,
): Promise<{ created: boolean; order: PlacedOrder }> {
  const token = newToken();
  const again = async () => {
    const existing = await db.order.findUnique({
      where: { checkoutId: req.checkoutId },
      select: { id: true, number: true },
    });
    if (!existing) return null;
    await db.order.update({ where: { id: existing.id }, data: { accessTokenHash: sha256(token) } });
    return { created: false, order: { number: existing.number, token } };
  };
  const earlier = await again();
  if (earlier) return earlier;

  try {
    const number = await db.$transaction(async (tx) => {
      // One order at a time per address and per number (always in this order, so two locks can't deadlock), so the
      // limits below hold however many requests arrive at once.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`order-ip:${clientIp}`}))`;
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

      const quote = await quoteCart(tx, visible, { items: req.items, city: req.city });
      if (quote.problems.length) throw new ApiProblem(409, 'CART_CHANGED', quote.problems.join(' '));
      if (req.expectedTotalPaisa != null && req.expectedTotalPaisa !== quote.totalPaisa) {
        throw new ApiProblem(
          409,
          'CART_CHANGED',
          `The total is now ${formatPKR(quote.totalPaisa)}. Check it, then place the order again.`,
        );
      }
      // Rows locked in one order (by id), so two orders for the same books can't deadlock.
      for (const line of [...quote.lines].sort((a, b) => a.editionId.localeCompare(b.editionId))) {
        const take =
          line.maxQuantity != null ? line.quantity : Math.min(line.quantity, await stockOf(tx, line.editionId));
        if (take === 0) continue;
        // Only if the copies are still there: of two orders racing for the last copies, one gets them.
        const held = await tx.edition.updateMany({
          where: { id: line.editionId, stockQty: { gte: take } },
          data: { stockQty: { decrement: take } },
        });
        if (held.count === 0) {
          throw new ApiProblem(
            409,
            'CART_CHANGED',
            `Someone just bought the last copies of ${line.title}. Check your cart.`,
          );
        }
      }
      const order = await tx.order.create({
        data: {
          checkoutId: req.checkoutId,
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
          paymentMethod: 'COD',
          subtotalPaisa: quote.subtotalPaisa,
          shippingPaisa: quote.delivery!.feePaisa,
          totalPaisa: quote.totalPaisa,
          items: {
            create: quote.lines.map((l) => ({
              editionId: l.editionId,
              title: l.title,
              formatLabel: editionLabel(l.format, l.languageCode),
              unitPricePaisa: l.unitPricePaisa,
              quantity: l.quantity,
              lineTotalPaisa: l.unitPricePaisa * l.quantity,
            })),
          },
          events: { create: { type: 'placed', message: 'Order placed: cash on delivery' } },
        },
        select: { number: true },
      });
      return order.number;
    });
    return { created: true, order: { number, token } };
  } catch (error) {
    // The same checkout arrived twice at once: the other request placed it.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const placed = await again();
      if (placed) return placed;
    }
    throw error;
  }
}

const stockOf = async (tx: Prisma.TransactionClient, id: string) =>
  (await tx.edition.findUniqueOrThrow({ where: { id }, select: { stockQty: true } })).stockQty;

/** The order as its customer sees it, only with the secret from their link; null otherwise (a plain 404). */
export async function customerOrder(db: PrismaClient, number: number, token: string): Promise<CustomerOrder | null> {
  const order = await db.order.findUnique({
    where: { number },
    include: { items: { orderBy: { id: 'asc' } } },
  });
  if (!order?.accessTokenHash) return null;
  const given = Buffer.from(sha256(token), 'hex');
  if (!timingSafeEqual(given, Buffer.from(order.accessTokenHash, 'hex'))) return null;
  return {
    number: order.number,
    status: order.status,
    placedAt: order.placedAt.toISOString(),
    customerName: order.customerName,
    phone: maskedPhone(order.phone),
    paymentMethod: order.paymentMethod,
    address: { city: order.shipCity, area: order.shipArea, line1: order.shipLine1, landmark: order.shipLandmark },
    items: order.items.map((i) => ({
      title: i.title,
      formatLabel: i.formatLabel,
      quantity: i.quantity,
      unitPricePaisa: i.unitPricePaisa,
      lineTotalPaisa: i.lineTotalPaisa,
    })),
    subtotalPaisa: order.subtotalPaisa,
    shippingPaisa: order.shippingPaisa,
    discountPaisa: order.discountPaisa,
    totalPaisa: order.totalPaisa,
  };
}
