import type { Prisma, PrismaClient } from '@rp/db';
import { PAY_WITHIN_HOURS } from '@rp/shared/payments';
import { returnStock } from './admin-orders';

// Bank-transfer orders not paid in time are cancelled, and the copies they held go back on sale. The worker runs this
// every few minutes. Each order moves in one conditional update, as staff steps do, so a receipt arriving at the same
// moment, or a second run, can't cancel an order twice or cancel one that is no longer waiting for payment.

const BATCH = 100;

const unpaidBy = (now: Date) =>
  ({
    status: 'PENDING_CONFIRMATION',
    paymentMethod: 'BANK_TRANSFER',
    paymentStatus: 'UNPAID',
    payBy: { lte: now },
  }) satisfies Prisma.OrderWhereInput;

/** Cancels the orders whose time to pay has passed, oldest deadline first; returns their numbers. */
export async function expireUnpaidOrders(db: PrismaClient, now = new Date()): Promise<number[]> {
  const expired: number[] = [];
  for (;;) {
    const due = await db.order.findMany({
      where: unpaidBy(now),
      select: { id: true, number: true },
      orderBy: { payBy: 'asc' },
      take: BATCH,
    });
    for (const order of due) {
      const cancelled = await db.$transaction(async (tx) => {
        const { count } = await tx.order.updateMany({
          where: { id: order.id, ...unpaidBy(now) },
          data: { status: 'CANCELLED', cancelledAt: new Date() },
        });
        if (!count) return false;
        await returnStock(tx, order.id);
        await tx.orderEvent.create({
          data: {
            orderId: order.id,
            type: 'expired',
            message: `Bank transfer not received within ${PAY_WITHIN_HOURS} hours`,
          },
        });
        return true;
      });
      if (cancelled) expired.push(order.number);
    }
    // A full batch may have more behind it; the ones just cancelled no longer match.
    if (due.length < BATCH) return expired;
  }
}
