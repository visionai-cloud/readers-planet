import { describe, expect, it } from 'vitest';
import {
  bookRequestSchema,
  goodreadsLink,
  HELP_PAGES,
  helpPageInputSchema,
  helpPageOf,
  ratingLabel,
  storeSettingsSchema,
} from './content';

describe('HELP_PAGES', () => {
  it('lists each page once, with the footer group it goes in', () => {
    const slugs = HELP_PAGES.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(slugs).toEqual([
      'about',
      'contact',
      'payment-methods',
      'returns',
      'cancel-an-order',
      'faq',
      'privacy',
      'terms',
      'careers',
      'our-shop',
      'publish-with-us',
    ]);
    expect(helpPageOf('returns')).toMatchObject({ title: 'Returns and refunds', group: 'help' });
    expect(helpPageOf('nope')).toBeUndefined();
  });
});

describe('storeSettingsSchema', () => {
  it('takes each detail as text, blank as not set, and checks links and return days', () => {
    expect(
      storeSettingsSchema.parse({
        legalName: ' Readers Planet (Pvt) Ltd ',
        ntn: '',
        supportEmail: 'help@example.pk',
        address: null,
        supportHours: 'Mon–Sat, 10 am – 7 pm',
        returnDays: 7,
        giftWrapPaisa: 15_000,
        instagram: 'https://instagram.com/readersplanet',
        facebook: '',
        tiktok: null,
        youtube: '',
      }),
    ).toEqual({
      legalName: 'Readers Planet (Pvt) Ltd',
      ntn: null,
      supportEmail: 'help@example.pk',
      address: null,
      supportHours: 'Mon–Sat, 10 am – 7 pm',
      returnDays: 7,
      giftWrapPaisa: 15_000,
      instagram: 'https://instagram.com/readersplanet',
      facebook: null,
      tiktok: null,
      youtube: null,
    });
    const bad = storeSettingsSchema.safeParse({
      supportEmail: 'not an email',
      instagram: 'instagram.com/x',
      returnDays: 0,
      giftWrapPaisa: -100,
    });
    expect(bad.error?.issues.map((i) => [i.path[0], i.message])).toEqual([
      ['supportEmail', 'Enter an email address, like help@example.pk'],
      ['returnDays', 'Enter 1 to 90 days, or leave it blank'],
      ['giftWrapPaisa', 'Enter a fee of Rs 0 to Rs 10,000, or leave it blank'],
      ['instagram', 'Enter the full link, starting https://'],
    ]);
  });

  it('offers gift wrap at a fee (free at 0), or not at all when blank', () => {
    expect(storeSettingsSchema.parse({}).giftWrapPaisa).toBeNull();
    expect(storeSettingsSchema.parse({ giftWrapPaisa: null }).giftWrapPaisa).toBeNull();
    expect(storeSettingsSchema.parse({ giftWrapPaisa: 0 }).giftWrapPaisa).toBe(0);
    expect(storeSettingsSchema.safeParse({ giftWrapPaisa: 1_000_001 }).success).toBe(false);
    expect(storeSettingsSchema.safeParse({ giftWrapPaisa: 150.5 }).success).toBe(false);
  });
});

describe('helpPageInputSchema', () => {
  it('needs a title and some text to publish, and keeps the text as written', () => {
    expect(helpPageInputSchema.parse({ title: ' Returns ', body: 'Line one\n\nLine two', isPublished: true })).toEqual({
      title: 'Returns',
      body: 'Line one\n\nLine two',
      isPublished: true,
    });
    expect(
      helpPageInputSchema.safeParse({ title: 'Returns', body: '  ', isPublished: true }).error?.issues[0]?.message,
    ).toBe('Write the page before publishing it');
    expect(helpPageInputSchema.safeParse({ title: 'Returns', body: '', isPublished: false }).success).toBe(true);
  });
});

describe('bookRequestSchema', () => {
  it('takes the book and how to reach the customer, with the phone in one form', () => {
    expect(
      bookRequestSchema.parse({ title: ' Mushaf ', author: 'Nimra Ahmed', isbn: '', phone: '0300 1234567', note: '' }),
    ).toEqual({
      title: 'Mushaf',
      author: 'Nimra Ahmed',
      isbn: null,
      language: 'any',
      format: 'any',
      copies: 1,
      phone: '+923001234567',
      replyBy: 'whatsapp',
      email: null,
      note: null,
    });
    const bad = bookRequestSchema.safeParse({ title: '', phone: '12', isbn: '123', copies: 0, language: 'fr' });
    expect(bad.error?.issues.map((i) => i.path[0])).toEqual(['title', 'isbn', 'language', 'copies', 'phone']);
  });

  it('needs an email address only when the customer wants the reply by email', () => {
    const base = { title: 'Mushaf', phone: '0300 1234567' };
    expect(bookRequestSchema.safeParse({ ...base, replyBy: 'sms' }).success).toBe(true);
    expect(bookRequestSchema.safeParse({ ...base, replyBy: 'email' }).error?.issues[0]).toMatchObject({
      path: ['email'],
      message: 'Enter your email address, or choose WhatsApp or SMS',
    });
    expect(bookRequestSchema.parse({ ...base, replyBy: 'email', email: 'sana@example.com' }).email).toBe(
      'sana@example.com',
    );
  });
});

describe('ratingLabel and goodreadsLink', () => {
  it('reads a Goodreads rating as people do, and links to the book there by its ISBN', () => {
    expect(ratingLabel({ rating: 427, count: 1_234_567 })).toEqual({
      value: '4.27',
      count: '1,234,567 ratings on Goodreads',
    });
    expect(ratingLabel({ rating: 400, count: 1 })).toEqual({ value: '4.00', count: '1 rating on Goodreads' });
    expect(goodreadsLink('9780735211292')).toBe('https://www.goodreads.com/book/isbn/9780735211292');
    expect(goodreadsLink(null)).toBeNull();
  });
});
