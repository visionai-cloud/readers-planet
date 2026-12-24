// Customers' alerts, shared by the API and the web app: back in stock, a lower price, or new books by an author they
// follow. Staff send them by hand for now (a prepared WhatsApp message or email, from the admin).
import { z } from 'zod';
import { SLUG_PATTERN, type BookFormat } from './catalog';

export const ALERT_KINDS = ['BACK_IN_STOCK', 'PRICE_DROP', 'NEW_BOOKS'] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];
export type AlertChannel = 'WHATSAPP' | 'EMAIL';

/** POST /api/v1/account/alerts: an edition (back in stock, a lower price), or an author by their address (new books). */
export const alertInputSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('BACK_IN_STOCK'), editionId: z.uuid() }).strict(),
  z.object({ kind: z.literal('PRICE_DROP'), editionId: z.uuid() }).strict(),
  z.object({ kind: z.literal('NEW_BOOKS'), authorSlug: z.string().max(120).regex(SLUG_PATTERN) }).strict(),
]);
export type AlertInput = z.infer<typeof alertInputSchema>;

/** POST /api/v1/admin/alerts/notified: the alerts staff have just sent. */
export const alertsNotifiedSchema = z.object({ ids: z.array(z.uuid()).min(1).max(200) }).strict();

/** An edition, as an alert names it. */
export interface AlertEdition {
  id: string;
  format: BookFormat;
  languageCode: string;
}

/** A customer's own alert (GET /api/v1/account/alerts). */
export interface AccountAlert {
  id: string;
  kind: AlertKind;
  channel: AlertChannel;
  /** Back in stock and price drop: the book and edition. */
  book: { slug: string; title: string; edition: AlertEdition } | null;
  /** New books: the author. */
  author: { slug: string; name: string } | null;
  /** Price drop: they're told once it costs less than this. */
  belowPaisa: number | null;
  createdAt: string;
  /** When the shop last told them; back in stock and price drop are done then. */
  notifiedAt: string | null;
}

/** One customer to tell, in the admin. */
export interface AlertRecipient {
  alertId: string;
  /** As on their account. */
  name: string;
  phone: string | null;
  email: string | null;
  channel: AlertChannel;
  /** YYYY-MM-DD: when they asked (or, for new books, when they were last told). */
  since: string;
  /** New books: the books new to them, newest first. */
  newBooks: { slug: string; title: string }[];
}

/** Something customers asked to hear about that has happened: a book back in stock, cheaper, or new by an author. */
export interface AlertGroup {
  kind: AlertKind;
  book: { slug: string; title: string; edition: AlertEdition; pricePaisa: number } | null;
  author: { slug: string; name: string } | null;
  recipients: AlertRecipient[];
}

/** GET /api/v1/admin/alerts: what to send now, and how many alerts are still waiting for their book or author. */
export interface AdminAlerts {
  groups: AlertGroup[];
  /** Customers to tell now (the groups' recipients). */
  due: number;
  waiting: number;
}
