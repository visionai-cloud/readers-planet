import type { AlertGroup, AlertRecipient } from '@rp/shared/alerts';
import { describe, expect, it } from 'vitest';
import { alertContact, alertMessage } from './admin-alerts';

const ORIGIN = 'https://readersplanet.pk';
const recipient = (over: Partial<AlertRecipient> = {}): AlertRecipient => ({
  alertId: 'a1',
  name: 'Ayesha Khan',
  phone: '+923001234567',
  email: 'ayesha@example.test',
  channel: 'WHATSAPP',
  since: '2026-12-01',
  newBooks: [],
  ...over,
});
const book = {
  slug: 'mindset',
  title: 'Mindset',
  edition: { id: 'e1', format: 'PAPERBACK' as const, languageCode: 'en' },
  pricePaisa: 120_000,
};
const group = (over: Partial<AlertGroup>): AlertGroup => ({
  kind: 'BACK_IN_STOCK',
  book,
  author: null,
  recipients: [],
  ...over,
});

describe('alertMessage (what staff send)', () => {
  it('says what happened, by first name, with the link to order', () => {
    expect(alertMessage(group({}), recipient(), ORIGIN)).toEqual({
      subject: 'Back in stock: Mindset',
      text: 'Hello Ayesha, good news from Readers Planet: Mindset (Paperback, English) is back in stock. Order it here: https://readersplanet.pk/books/mindset',
    });
    expect(alertMessage(group({ kind: 'PRICE_DROP' }), recipient(), ORIGIN)).toEqual({
      subject: 'A lower price: Mindset',
      text: 'Hello Ayesha, Mindset (Paperback, English) now costs Rs 1,200 at Readers Planet. Order it here: https://readersplanet.pk/books/mindset',
    });
  });

  it('names the new books by an author followed, and links to the author', () => {
    const follow = group({ kind: 'NEW_BOOKS', book: null, author: { slug: 'umera-ahmed', name: 'Umera Ahmed' } });
    const books = [
      { slug: 'alif', title: 'Alif' },
      { slug: 'aab-e-hayat', title: 'Aab-e-Hayat' },
    ];
    expect(alertMessage(follow, recipient({ newBooks: books }), ORIGIN)).toEqual({
      subject: 'New from Umera Ahmed',
      text: 'Hello Ayesha, new from Umera Ahmed at Readers Planet: Alif and Aab-e-Hayat. See them here: https://readersplanet.pk/authors/umera-ahmed',
    });
  });
});

describe('alertContact (how staff send it)', () => {
  it('opens WhatsApp with the message, or an email when that is how they asked to hear', () => {
    const message = { subject: 'Back in stock: Mindset', text: 'Hello Ayesha' };
    expect(alertContact(recipient(), message)).toEqual({
      label: 'Message on WhatsApp',
      href: 'https://wa.me/923001234567?text=Hello%20Ayesha',
    });
    expect(alertContact(recipient({ channel: 'EMAIL', phone: null }), message)).toEqual({
      label: 'Send an email',
      href: 'mailto:ayesha@example.test?subject=Back%20in%20stock%3A%20Mindset&body=Hello%20Ayesha',
    });
    // Asked by WhatsApp, but the number has gone from the account since: by email instead.
    expect(alertContact(recipient({ phone: null }), message)?.label).toBe('Send an email');
    expect(alertContact(recipient({ channel: 'EMAIL', phone: null, email: null }), message)).toBeNull();
  });
});
