import type { FulfilmentStatus, OrderStatus, PaymentMethod, PaymentStatus } from '@rp/shared/admin-orders';
import { orderStatus } from '@/lib/admin-orders';
import type { StockTone } from '@/lib/stock';

const DOT: Record<StockTone, string> = { ok: 'bg-ok', warn: 'bg-warn', pre: 'bg-pre', out: 'bg-faint' };

/** An order's state as a dot and its words (the words alone carry the meaning). */
export function OrderStatusLabel({
  order,
}: {
  order: {
    status: OrderStatus;
    fulfilmentStatus: FulfilmentStatus;
    paymentMethod?: PaymentMethod;
    paymentStatus?: PaymentStatus;
  };
}) {
  const { label, tone } = orderStatus(order);
  return (
    <span className="inline-flex items-center gap-2 text-sm font-semibold whitespace-nowrap">
      <span aria-hidden className={`size-2 shrink-0 rounded-full ${DOT[tone]}`} />
      {label}
    </span>
  );
}
