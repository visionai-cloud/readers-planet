import { formatPKR } from '@rp/shared';
import type { CustomerOrder, OrderProgress } from '@rp/shared/checkout';

// Where an order has got to, as its customer reads it: four steps, or the steps so far and a cancellation (or the
// parcel coming back).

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
const DEADLINE = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
  timeZone: 'Asia/Karachi',
});

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Karachi' });

/**
 * The line under a tracked order's number (design: m-track.html): when it was placed, how it is paid, and the amount,
 * "to pay the rider" while a cash on delivery order is still to arrive.
 */
export function trackSummary(order: Tracked & { totalPaisa: number }): string {
  const cod = order.paymentMethod === 'COD';
  const open = order.status !== 'CANCELLED' && order.status !== 'COMPLETED' && !order.progress.deliveredAt;
  return [
    `Placed ${DAY.format(new Date(order.progress.placedAt))}`,
    cod ? 'Cash on delivery' : 'Bank transfer',
    `${formatPKR(order.totalPaisa)}${cod && open ? ' to pay the rider' : ''}`,
  ].join(' · ');
}

/** A time to pay by, with its weekday: `Sat 19 Dec, 9:00 am`. */
export const payByLabel = (iso: string) => DEADLINE.format(new Date(iso)).replace(/^(\w+),? /, '$1 ');

type Tracked = {
  status: CustomerOrder['status'];
  paymentMethod: CustomerOrder['paymentMethod'];
  paymentStatus?: CustomerOrder['paymentStatus'];
  progress: OrderProgress;
};

/** Where the order is, in one line, agreeing with its steps. */
export function orderHeadline(order: Tracked): string {
  const p = order.progress;
  if (p.returned) return 'Returned to us';
  if (order.status === 'CANCELLED') {
    return p.notPaidInTime ? 'Cancelled: payment not received in time' : 'Cancelled';
  }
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
  const courier = p.courier
    ? [`${p.courier}${p.trackingNo ? `, tracking number ${p.trackingNo}` : ''}`, p.shippedAt && time(p.shippedAt)]
        .filter(Boolean)
        .join(' · ')
    : null;
  // Sent, then brought back by the courier (refused at the door, not home): the journey, then that it came back.
  if (p.returned) {
    return [
      placed,
      ...(p.confirmedAt ? [{ label: confirmLabel, detail: time(p.confirmedAt), state: 'done' as const }] : []),
      { label: 'With the courier', detail: courier, state: 'done' },
      {
        label: 'Returned to us',
        detail: [
          p.cancelledAt && time(p.cancelledAt),
          'The courier brought the parcel back. Message us on WhatsApp if you didn’t expect this',
        ]
          .filter(Boolean)
          .join(' · '),
        state: 'cancelled',
      },
    ];
  }
  if (order.status === 'CANCELLED') {
    return [
      placed,
      ...(p.confirmedAt ? [{ label: confirmLabel, detail: time(p.confirmedAt), state: 'done' as const }] : []),
      {
        label: 'Cancelled',
        detail: [
          p.cancelledAt && time(p.cancelledAt),
          p.notPaidInTime
            ? 'We didn’t receive your bank transfer in time, so the books went back on sale'
            : 'Message us on WhatsApp if you didn’t expect this',
        ]
          .filter(Boolean)
          .join(' · '),
        state: 'cancelled',
      },
    ];
  }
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
              : `Send your bank transfer receipt ${takesReceipt ? 'from this page' : 'from the order link you got at checkout'}${p.payBy ? ` by ${payByLabel(p.payBy)}` : ''}`,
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
