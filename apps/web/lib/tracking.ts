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
  progress: OrderProgress;
};

/** Where the order is, in one line, agreeing with its steps. */
export function orderHeadline(order: Tracked): string {
  const p = order.progress;
  if (order.status === 'CANCELLED') return 'Cancelled';
  if (p.deliveredAt || order.status === 'COMPLETED') return 'Delivered';
  if (p.shippedAt) return 'With the courier';
  if (p.confirmedAt) return 'Confirmed: we’re packing your books';
  return 'Waiting for us to confirm it with you';
}

/** The steps; `phone` (masked) names the number we'll call, where the page may show it. */
export function progressSteps(order: Tracked, { phone }: { phone?: string } = {}): ProgressStep[] {
  const p = order.progress;
  const placed: ProgressStep = { label: 'Order placed', detail: time(p.placedAt), state: 'done' };
  if (order.status === 'CANCELLED') {
    return [
      placed,
      ...(p.confirmedAt ? [{ label: 'Confirmed with you', detail: time(p.confirmedAt), state: 'done' as const }] : []),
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
    {
      label: 'Confirmed with you',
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
