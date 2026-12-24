// Store content staff manage in the admin: store details, help and policy pages, social posts, book requests, and the
// Goodreads rating typed for each book. Server and admin or store forms (it imports zod).
import { z } from 'zod';
import { normalizeIsbn } from './isbn';
import { normalizePakistaniMobile } from './phone';
import { MAX_POST_LABEL, MAX_SOCIAL_POSTS, SOCIAL_IMAGE_PATH, socialNetwork } from './social';

/** Where a help page is linked in the desktop footer (the phone footer lists them all together). */
export type HelpGroup = 'help' | 'about' | 'legal';

/**
 * The help and policy pages the store has a place for, in footer order. Staff write and publish each one; until then
 * neither the page nor its links exist.
 */
export const HELP_PAGES = [
  { slug: 'about', title: 'About us', group: 'about' },
  { slug: 'contact', title: 'Contact us', group: 'help' },
  { slug: 'payment-methods', title: 'Payment methods', group: 'help' },
  { slug: 'returns', title: 'Returns and refunds', group: 'help' },
  { slug: 'cancel-an-order', title: 'Cancel an order', group: 'help' },
  { slug: 'faq', title: 'FAQ', group: 'help' },
  { slug: 'privacy', title: 'Privacy policy', group: 'legal' },
  { slug: 'terms', title: 'Terms and conditions', group: 'legal' },
  { slug: 'careers', title: 'Careers', group: 'about' },
  { slug: 'our-shop', title: 'Our shop', group: 'about' },
  { slug: 'publish-with-us', title: 'Publish with us', group: 'about' },
] as const satisfies readonly { slug: string; title: string; group: HelpGroup }[];

export type HelpSlug = (typeof HELP_PAGES)[number]['slug'];
export const helpPageOf = (slug: string) => HELP_PAGES.find((p) => p.slug === slug);

/** Optional text: trimmed, and blank means "not set" (stored as null). */
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => v || null);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const link = optional(300).refine(
  (v) => v == null || /^https:\/\/\S+$/.test(v),
  'Enter the full link, starting https://',
);

/** PUT /api/v1/admin/settings: the store's details. Each one shows in the store only once set. */
export const storeSettingsSchema = z.object({
  legalName: optional(200),
  ntn: optional(40),
  supportEmail: optional(200).refine((v) => v == null || EMAIL.test(v), 'Enter an email address, like help@example.pk'),
  address: optional(500),
  supportHours: optional(100),
  returnDays: z
    .number()
    .int()
    .min(1, 'Enter 1 to 90 days, or leave it blank')
    .max(90, 'Enter 1 to 90 days, or leave it blank')
    .nullish()
    .transform((v) => v ?? null),
  /** Gift wrap at checkout: its fee (0: free), or null: not offered. */
  giftWrapPaisa: z
    .number()
    .int('Enter a fee of Rs 0 to Rs 10,000, or leave it blank')
    .min(0, 'Enter a fee of Rs 0 to Rs 10,000, or leave it blank')
    .max(1_000_000, 'Enter a fee of Rs 0 to Rs 10,000, or leave it blank')
    .nullish()
    .transform((v) => v ?? null),
  instagram: link,
  facebook: link,
  tiktok: link,
  youtube: link,
});

export type StoreSettings = z.infer<typeof storeSettingsSchema>;

/** PUT /api/v1/admin/pages/:slug: a help page's title and text, and whether the store shows it. */
export const helpPageInputSchema = z
  .object({
    title: z.string().trim().min(1, 'Give the page a title').max(120),
    body: z.string().max(20_000, 'Keep the page under 20,000 characters'),
    isPublished: z.boolean(),
  })
  .refine((p) => !p.isPublished || p.body.trim().length > 0, {
    path: ['body'],
    message: 'Write the page before publishing it',
  });

export type HelpPageInput = z.infer<typeof helpPageInputSchema>;

export const POST_LINK_PROBLEM = 'Paste the post’s link from Instagram, TikTok, YouTube or Facebook, starting https://';
const postLink = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v.startsWith('https://') && socialNetwork(v) !== null, POST_LINK_PROBLEM);
const postLabel = z.string().trim().min(1, 'Write a few words to go on the picture').max(MAX_POST_LABEL);

/** POST /api/v1/admin/social: a post for the home page's feed, its picture uploaded first (…/social/images). */
export const socialPostInputSchema = z
  .object({ imagePath: z.string().regex(SOCIAL_IMAGE_PATH), url: postLink, label: postLabel })
  .strict();

/** PATCH /api/v1/admin/social/:id: a post's link or label. */
export const socialPostPatchSchema = z
  .object({ url: postLink, label: postLabel })
  .partial()
  .strict()
  .refine((p) => p.url !== undefined || p.label !== undefined, 'Nothing to change');

/** PUT /api/v1/admin/social/order: every post once, in the new order. */
export const socialPostsOrderSchema = z
  .object({
    ids: z
      .array(z.uuid())
      .min(1)
      .max(MAX_SOCIAL_POSTS)
      .refine((ids) => new Set(ids).size === ids.length, 'Each post goes in once.'),
  })
  .strict();

export const REQUEST_LANGUAGES = [
  { value: 'any', label: 'Any' },
  { value: 'en', label: 'English' },
  { value: 'ur', label: 'Urdu' },
  { value: 'ur-translation', label: 'Urdu translation of an English book' },
] as const;
export const REQUEST_FORMATS = [
  { value: 'any', label: 'Any' },
  { value: 'paperback', label: 'Paperback' },
  { value: 'hardcover', label: 'Hardcover' },
  { value: 'old', label: 'Old or out-of-print copy' },
] as const;
export const REPLY_BY = [
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'sms', label: 'SMS' },
  { value: 'email', label: 'Email' },
] as const;
const oneOf = <T extends readonly { value: string }[]>(list: T) =>
  z.enum(list.map((o) => o.value) as [T[number]['value'], ...T[number]['value'][]]);

/** POST /api/v1/book-requests: a book the store doesn't have, and how to reach the customer. */
export const bookRequestSchema = z
  .object({
    title: z.string().trim().min(1, 'Enter the title').max(300),
    author: optional(200),
    isbn: optional(20).transform((v, ctx) => {
      if (v == null) return null;
      const isbn = normalizeIsbn(v);
      if (!isbn) ctx.addIssue({ code: 'custom', message: 'Check the ISBN, or leave it blank' });
      return isbn;
    }),
    language: oneOf(REQUEST_LANGUAGES).default('any'),
    format: oneOf(REQUEST_FORMATS).default('any'),
    copies: z
      .number()
      .int()
      .min(1, 'Ask for at least 1 copy')
      .max(500, 'For more than 500 copies, message us')
      .default(1),
    phone: z.string().transform((v, ctx) => {
      const phone = normalizePakistaniMobile(v);
      if (!phone) ctx.addIssue({ code: 'custom', message: 'Enter a mobile number, like 0300 1234567' });
      return phone ?? '';
    }),
    replyBy: oneOf(REPLY_BY).default('whatsapp'),
    email: optional(200).refine((v) => v == null || EMAIL.test(v), 'Enter an email address, like you@example.com'),
    note: optional(1000),
  })
  .refine((r) => r.replyBy !== 'email' || r.email != null, {
    path: ['email'],
    message: 'Enter your email address, or choose WhatsApp or SMS',
  });

export type BookRequestInput = z.input<typeof bookRequestSchema>;
export type BookRequest = z.output<typeof bookRequestSchema>;

/** GET /api/v1/store: what the store shows of its details, and the help pages that are published. */
export interface StoreContent {
  settings: StoreSettings;
  pages: { slug: HelpSlug; title: string }[];
}

/** GET /api/v1/pages/:slug: a published help page. */
export interface HelpPage {
  slug: HelpSlug;
  title: string;
  body: string;
  updatedAt: string;
}

/** A book's Goodreads rating: the average in hundredths (427 is 4.27) and how many ratings it is from. */
export interface GoodreadsRating {
  rating: number;
  count: number;
}

/** `4.27` and `1,234 ratings on Goodreads`. */
export const ratingLabel = ({ rating, count }: GoodreadsRating) => ({
  value: (rating / 100).toFixed(2),
  count: `${count.toLocaleString('en')} rating${count === 1 ? '' : 's'} on Goodreads`,
});

/** The book's page on Goodreads, found by its ISBN-13 (no key needed); null without one. */
export const goodreadsLink = (isbn13: string | null) =>
  isbn13 ? `https://www.goodreads.com/book/isbn/${isbn13}` : null;
