import { formatPKR } from '@rp/shared';
import type { AccountAlert, AlertChannel, AlertKind } from '@rp/shared/alerts';
import { formatLabel } from './edition';

// Customers' alerts on the store: which alert a button stands for, and how the account lists them.

/** What a button sets: an edition back in stock or cheaper, or new books by an author. */
export type AlertTarget =
  { kind: 'BACK_IN_STOCK' | 'PRICE_DROP'; editionId: string } | { kind: 'NEW_BOOKS'; authorSlug: string };

/**
 * The customer's alert for this target, if set. A one-off alert (back in stock, price drop) already sent counts as not
 * set, so it can be asked for again; following an author goes on after each message.
 */
export function findAlert(alerts: AccountAlert[], t: AlertTarget): AccountAlert | undefined {
  return alerts.find(
    (a) =>
      a.kind === t.kind &&
      (t.kind === 'NEW_BOOKS' ? a.author?.slug === t.authorSlug : a.book?.edition.id === t.editionId && !a.notifiedAt),
  );
}

const KIND: Record<AlertKind, string> = {
  BACK_IN_STOCK: 'Back in stock',
  PRICE_DROP: 'Price drop',
  NEW_BOOKS: 'New books',
};
export const alertKindLabel = (kind: AlertKind) => KIND[kind];

/** `Mindset, paperback`, or the author's name. */
export const alertTitle = (a: AccountAlert) =>
  a.book ? `${a.book.title}, ${formatLabel(a.book.edition.format).toLowerCase()}` : (a.author?.name ?? '');

const DAY = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Karachi',
});

/** What it waits for, or when they were told (a one-off alert is then done). */
export function alertNote(a: AccountAlert): string {
  if (a.notifiedAt && a.kind !== 'NEW_BOOKS') return `We told you on ${DAY.format(new Date(a.notifiedAt))}.`;
  if (a.kind === 'BACK_IN_STOCK') return 'Out of stock. We’ll tell you when it’s back.';
  if (a.kind === 'PRICE_DROP') return `We’ll tell you if it goes below ${formatPKR(a.belowPaisa ?? 0)}.`;
  return 'We’ll tell you when a new book of theirs arrives.';
}

export const channelLabel = (channel: AlertChannel) => (channel === 'WHATSAPP' ? 'By WhatsApp' : 'By email');
