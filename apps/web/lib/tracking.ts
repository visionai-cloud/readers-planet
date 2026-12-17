import type { CustomerOrder, OrderProgress } from '@rp/shared/checkout';

// Where an order has got to, as its customer reads it: four steps, or the steps so far and a cancellation.

export interface ProgressStep {
  label: string;
  detail: string | null;
  state: 'done' | 'current' | 'upcoming' | 'cancelled';
}

// Customers are in Pakistan: their times, wherever the server runs.
const TIME = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
  timeZone: 'Asia/Karachi',
});
const time = (iso: string) => TIME.format(new Date(iso));

type Tracked = {
  status: CustomerOrder['status'];
  paymentMethod: CustomerOrder['paymentMethod'];
  paymentStatus?: CustomerOrder['paymentStatus'];
  progress: OrderProgress;
};

/** Where the order is, in one line, agreeing with its steps. */
export function orderHeadline(order: Tracked): string {
  const p = order.progress;
  if (order.status === 'CANCELLED') return 'Cancelled';
  if (p.deliveredAt || order.status === 'COMPLETED') return 'Delivered';
  if (p.shippedAt) return 'With the courier';
  if (p.confirmedAt)
    return order.paymentMethod === 'COD' ? 'Confirmed: we’re packing your books' : 'Paid: we’re packing your books';
  if (order.paymentMethod === 'BANK_TRANSFER') {
    return order.paymentStatus === 'AWAITING_VERIFICATION'
      ? 'We’re checking your receipt'
      : 'Waiting for your bank transfer';
  }
  return 'Waiting for us to confirm it with you';
}

/**
 * The steps. `phone` (masked) names the number we'll call, where the page may show it; `takesReceipt` says the page
 * itself takes a bank transfer receipt (the order page does; tracking by number and phone doesn't).
 */
export function progressSteps(
  order: Tracked,
  { phone, takesReceipt = false }: { phone?: string; takesReceipt?: boolean } = {},
): ProgressStep[] {
  const p = order.progress;
  const placed: ProgressStep = { label: 'Order placed', detail: time(p.placedAt), state: 'done' };
  // Cash on delivery: we confirm with the customer. Bank transfer: the payment received confirms the order.
  const confirmLabel = order.paymentMethod === 'BANK_TRANSFER' ? 'Payment received' : 'Confirmed with you';
  if (order.status === 'CANCELLED') {
    return [
      placed,
      ...(p.confirmedAt ? [{ label: confirmLabel, detail: time(p.confirmedAt), state: 'done' as const }] : []),
      {
        label: 'Cancelled',
        detail: [p.cancelledAt && time(p.cancelledAt), 'Message us on WhatsApp if you didn’t expect this']
          .filter(Boolean)
          .join(' · '),
        state: 'cancelled',
      },
    ];
  }
  const courier = p.courier
    ? [`${p.courier}${p.trackingNo ? `, tracking number ${p.trackingNo}` : ''}`, p.shippedAt && time(p.shippedAt)]
        .filter(Boolean)
        .join(' · ')
    : null;
  const state = (done: boolean, current: boolean): ProgressStep['state'] =>
    done ? 'done' : current ? 'current' : 'upcoming';
  return [
    placed,
    order.paymentMethod === 'BANK_TRANSFER'
      ? {
          label: confirmLabel,
          detail: p.confirmedAt
            ? time(p.confirmedAt)
            : order.paymentStatus === 'AWAITING_VERIFICATION'
              ? 'We’re checking your receipt'
              : takesReceipt
                ? 'Send your bank transfer receipt from this page'
                : 'Send your bank transfer receipt from the order link you got at checkout',
          state: state(!!p.confirmedAt, !p.confirmedAt),
        }
      : {
          label: confirmLabel,
          detail: p.confirmedAt
            ? time(p.confirmedAt)
            : `We’ll call or WhatsApp you${phone ? ` on ${phone}` : ''} to confirm before we ship`,
          state: state(!!p.confirmedAt, !p.confirmedAt),
        },
    {
      label: 'With the courier',
      // Confirmed but not shipped yet: this is where the order is now.
      detail: courier ?? (p.confirmedAt ? 'We’re packing your books' : null),
      state: state(!!p.deliveredAt, !!p.confirmedAt && !p.deliveredAt),
    },
    {
      label: 'Delivered',
      detail: p.deliveredAt
        ? time(p.deliveredAt)
        : order.paymentMethod === 'COD'
          ? 'You pay the rider when it arrives'
          : null,
      state: state(!!p.deliveredAt, false),
    },
  ];
}
