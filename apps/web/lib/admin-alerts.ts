import { formatPKR } from '@rp/shared';
import type { AlertGroup, AlertRecipient } from '@rp/shared/alerts';
import { editionLabel } from './edition';
import { authorHref, bookHref } from './routes';
import { whatsappHref } from './store';

// The admin's alerts to send: the message for each customer, and the WhatsApp or email link that sends it.

const firstName = (name: string) => name.trim().split(/\s+/)[0] || 'there';
/** `Alif and Aab-e-Hayat`, `A, B and C`. */
const andList = (items: string[]) =>
  items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;

/** What to send this customer about what happened: the subject (for an email) and the words. */
export function alertMessage(group: AlertGroup, to: AlertRecipient, origin: string): { subject: string; text: string } {
  const hello = `Hello ${firstName(to.name)}`;
  if (group.kind === 'NEW_BOOKS' && group.author) {
    const url = new URL(authorHref(group.author.slug), origin).toString();
    return {
      subject: `New from ${group.author.name}`,
      text: `${hello}, new from ${group.author.name} at Readers Planet: ${andList(to.newBooks.map((b) => b.title))}. See them here: ${url}`,
    };
  }
  const book = group.book!;
  const url = new URL(bookHref(book.slug), origin).toString();
  const which = `${book.title} (${editionLabel(book.edition.format, book.edition.languageCode)})`;
  return group.kind === 'PRICE_DROP'
    ? {
        subject: `A lower price: ${book.title}`,
        text: `${hello}, ${which} now costs ${formatPKR(book.pricePaisa)} at Readers Planet. Order it here: ${url}`,
      }
    : {
        subject: `Back in stock: ${book.title}`,
        text: `${hello}, good news from Readers Planet: ${which} is back in stock. Order it here: ${url}`,
      };
}

/**
 * The link that sends it: WhatsApp with the words in place, or an email when that is how they asked to hear (or their
 * number has gone from the account). Null when there is no way to reach them.
 */
export function alertContact(
  to: AlertRecipient,
  { subject, text }: { subject: string; text: string },
): { label: string; href: string } | null {
  if (to.channel === 'WHATSAPP' && to.phone)
    return { label: 'Message on WhatsApp', href: whatsappHref(to.phone, text) };
  if (to.email) {
    const query = `subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
    return { label: 'Send an email', href: `mailto:${to.email}?${query}` };
  }
  return null;
}
