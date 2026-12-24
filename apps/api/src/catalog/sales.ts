import { Prisma } from '@rp/db';

/**
 * A sale that counts, for an "Order" aliased `o`: confirmed with the customer or completed, and not refused at the door
 * or refunded. Unconfirmed or refused COD orders cost nothing to place, so counting them would let anyone push a title
 * up the bestsellers, or onto another book's page.
 */
export const COUNTED_SALE = Prisma.sql`o.status IN ('CONFIRMED', 'COMPLETED')
    AND o."fulfilmentStatus" <> 'RETURNED_TO_ORIGIN' AND o."paymentStatus" <> 'REFUNDED'`;
