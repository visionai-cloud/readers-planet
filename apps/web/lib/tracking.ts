import { formatPKR } from '@rp/shared';
import type { CustomerOrder, OrderProgress } from '@rp/shared/checkout';

// Where an order has got to, as its customer reads it: four steps, or the steps so far and a cancellation (or the
// parcel coming back).

export interface JourneyStep {
  label: string;
  /** When it happened (ISO 8601); null until it does. */
  at: string | null;
  /** What to know about it. */
  note: string | null;
  /** The courier's number for the parcel, on the courier's step. */
  trackingNo?: string | null;
  state: 'done' | 'current' | 'upcoming' | 'cancelled';
}

export interface ProgressStep {
  label: string;
  detail: string | null;
  state: JourneyStep['state'];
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

type JourneyOptions = { phone?: string; takesReceipt?: boolean };

/** The steps with everything about each in one line: the timeline and the order page's drawings. */
export const progressSteps = (order: Tracked, options?: JourneyOptions): ProgressStep[] =>
  journey(order, options).map(({ label, at, note, trackingNo, state }) => {
    const about = trackingNo ? `${note}, tracking number ${trackingNo}` : note;
    const when = at && time(at);
    const parts = state === 'cancelled' ? [when, about] : [about, when];
    return { label, detail: parts.filter(Boolean).join(' · ') || null, state };
  });

/**
 * The steps. `phone` (masked) names the number we'll call, where the page may show it; `takesReceipt` says the page
 * itself takes a bank transfer receipt (the order page does; tracking by number and phone doesn't).
 */
export function journey(order: Tracked, { phone, takesReceipt = false }: JourneyOptions = {}): JourneyStep[] {
  const p = order.progress;
  const placed: JourneyStep = { label: 'Order placed', at: p.placedAt, note: null, state: 'done' };
  // Cash on delivery: we confirm with the customer. Bank transfer: the payment received confirms the order.
  const confirmLabel = order.paymentMethod === 'BANK_TRANSFER' ? 'Payment received' : 'Confirmed with you';
  const confirmed: JourneyStep[] = p.confirmedAt
    ? [{ label: confirmLabel, at: p.confirmedAt, note: null, state: 'done' }]
    : [];
  const courier = { label: 'With the courier', at: p.shippedAt, note: p.courier, trackingNo: p.trackingNo };
  // Sent, then brought back by the courier (refused at the door, not home): the journey, then that it came back.
  if (p.returned) {
    return [
      placed,
      ...confirmed,
      { ...courier, state: 'done' },
      {
        label: 'Returned to us',
        at: p.cancelledAt,
        note: 'The courier brought the parcel back. Message us on WhatsApp if you didn’t expect this',
        state: 'cancelled',
      },
    ];
  }
  if (order.status === 'CANCELLED') {
    return [
      placed,
      ...confirmed,
      {
        label: 'Cancelled',
        at: p.cancelledAt,
        note: p.notPaidInTime
          ? 'We didn’t receive your bank transfer in time, so the books went back on sale'
          : 'Message us on WhatsApp if you didn’t expect this',
        state: 'cancelled',
      },
    ];
  }
  const waiting =
    order.paymentMethod !== 'BANK_TRANSFER'
      ? `We’ll call or WhatsApp you${phone ? ` on ${phone}` : ''} to confirm before we ship`
      : order.paymentStatus === 'AWAITING_VERIFICATION'
        ? 'We’re checking your receipt'
        : `Send your bank transfer receipt ${takesReceipt ? 'from this page' : 'from the order link you got at checkout'}${p.payBy ? ` by ${payByLabel(p.payBy)}` : ''}`;
  return [
    placed,
    ...(confirmed.length ? confirmed : [{ label: confirmLabel, at: null, note: waiting, state: 'current' as const }]),
    {
      ...courier,
      // Confirmed but not shipped yet: this is where the order is now.
      note: p.courier ?? (p.confirmedAt ? 'We’re packing your books' : null),
      state: p.deliveredAt ? 'done' : p.confirmedAt ? 'current' : 'upcoming',
    },
    {
      label: 'Delivered',
      at: p.deliveredAt,
      note: !p.deliveredAt && order.paymentMethod === 'COD' ? 'You pay the rider when it arrives' : null,
      state: p.deliveredAt ? 'done' : 'upcoming',
    },
  ];
}

const STAMP_DAY = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', timeZone: 'Asia/Karachi' });
const STAMP_TIME = new Intl.DateTimeFormat('en-GB', {
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
  timeZone: 'Asia/Karachi',
});
/** A time as the date stamp prints it, on two lines: `17 Dec`, `9:00 am`. */
export const stampOf = (iso: string) => ({
  day: STAMP_DAY.format(new Date(iso)),
  time: STAMP_TIME.format(new Date(iso)),
});

/** What the order costs and how it is, or will be, paid; null with nothing to pay (a code covered it, or cancelled). */
export function trackMoney(order: Tracked & { totalPaisa: number }): { label: string; amount: string } | null {
  if (order.status === 'CANCELLED' || order.totalPaisa === 0) return null;
  const amount = formatPKR(order.totalPaisa);
  if (order.paymentMethod === 'COD') {
    const arrived = !!order.progress.deliveredAt || order.status === 'COMPLETED';
    return { label: arrived ? 'Paid to the rider' : 'To pay the rider', amount };
  }
  return { label: order.paymentStatus === 'PAID' ? 'Paid by bank transfer' : 'To pay by bank transfer', amount };
}
