// Request schemas for the admin catalog API (books, editions, people, publishers). Server side and admin forms only:
// it imports zod. The storefront uses catalog.ts.
import { z } from 'zod';
import { BOOK_FORMATS, CONTRIBUTOR_ROLES, SLUG_PATTERN, SUPPLIES } from './catalog';
import type { GoodreadsRating } from './content';
import { normalizeIsbn } from './isbn';
import {
  MAX_CAPTION_LENGTH,
  MAX_SAMPLE_PAGES,
  type SamplePage,
  VIDEO_LINK_PROBLEM,
  videoLink,
  youtubeVideo,
} from './look-inside';

/** BCP 47 language tag as stored on works and editions (`en`, `ur`, `pa-Arab`), in the column's 8 characters. */
export const LANGUAGE_PATTERN = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
/** The column holds 8 characters. */
export const MAX_LANGUAGE_LENGTH = 8;
const language = z.string().max(MAX_LANGUAGE_LENGTH).regex(LANGUAGE_PATTERN);
const uuid = z.uuid();
const text = (max: number) => z.string().trim().min(1).max(max);
/** Optional text: trimmed, and a blank value means "not set" (stored as null). */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((v) => (v ? v : null))
    .optional();
/** Money in whole paisa, up to Rs 1,000,000. */
export const MAX_PRICE_PAISA = 100_000_000;
export const MAX_STOCK = 1_000_000;
const paisa = z.number().int().min(0).max(MAX_PRICE_PAISA);
const count = (max: number) => z.number().int().min(1).max(max).nullable().optional();
const day = z.iso.date().nullable().optional();

/** A sale price must be below the normal price; null when it is (or when there is no sale). */
export function saleProblem({ pricePaisa, salePricePaisa }: { pricePaisa: number; salePricePaisa: number | null }) {
  return salePricePaisa != null && salePricePaisa >= pricePaisa
    ? 'The sale price must be below the normal price'
    : null;
}

const contributorsField = z
  .array(z.object({ contributorId: uuid, role: z.enum(CONTRIBUTOR_ROLES) }))
  .max(50)
  .refine((list) => new Set(list.map((c) => `${c.contributorId}:${c.role}`)).size === list.length, {
    message: 'Each person is listed once per role',
  });

/** The extra categories one book can have, besides its main one. */
export const MAX_EXTRA_CATEGORIES = 20;
const categoriesField = z
  .object({ primary: uuid, others: z.array(uuid).max(MAX_EXTRA_CATEGORIES).default([]) })
  .superRefine((c, ctx) => {
    if (c.others.includes(c.primary) || new Set(c.others).size !== c.others.length) {
      ctx.addIssue({ code: 'custom', path: ['others'], message: 'Each category is listed once' });
    }
  })
  .nullable();

const workFields = {
  title: text(300),
  titleUr: optionalText(300),
  /** Web address; made from the title when not given. */
  slug: z.string().regex(SLUG_PATTERN).max(120).optional(),
  originalLanguage: language,
  description: optionalText(10_000),
  isActive: z.boolean(),
  /** In display order: the first author is the one on cards. Replaces the whole list. */
  contributors: contributorsField,
  /** The primary category gives the breadcrumb; null means none yet (the book stays out of the store). */
  categories: categoriesField,
  /**
   * The book's Goodreads rating, typed by staff from its Goodreads page: the average in hundredths (4.27 is 427) and
   * how many ratings it is from. Null for none.
   */
  goodreads: z
    .object({
      rating: z.number().int().min(0).max(500, 'Goodreads ratings go up to 5'),
      count: z.number().int().min(1, 'Enter how many ratings').max(100_000_000),
    })
    .nullable(),
};

/** POST /api/v1/admin/catalog/works */
export const workInputSchema = z
  .object({ ...workFields, isActive: workFields.isActive.default(true) })
  .partial({ titleUr: true, description: true, contributors: true, categories: true, goodreads: true })
  .strict();

/** PATCH /api/v1/admin/catalog/works/:id: any subset of the fields. */
export const workPatchSchema = z.object(workFields).partial().strict();

export const BULK_WORK_ACTIONS = ['hide', 'show', 'move', 'add', 'sale', 'end-sale', 'stock'] as const;
export type BulkWorkAction = (typeof BULK_WORK_ACTIONS)[number];
const SALE_PERCENT = 'Enter how much off: 1% to 90%';
const STOCK_COPIES = 'Enter the copies in stock: a whole number from 0 to 1,000,000';
/**
 * POST /api/v1/admin/catalog/works/bulk: books ticked in the list, hidden from the store or shown on it, or moved to a
 * category (it becomes their main one, replacing the old main; other categories stay) or added to one (as an extra;
 * the main one for a book with none); or every edition put on sale at `percent` off (salePriceFor), or taken off sale;
 * or every edition's stock set to `stockQty` (a stock count: set outright).
 */
export const bulkWorksSchema = z
  .object({
    ids: z.array(z.uuid()).min(1, 'Tick the books first').max(100, 'Tick 100 books or fewer at once'),
    action: z.enum(BULK_WORK_ACTIONS),
    categoryId: z.uuid().optional(),
    percent: z.number(SALE_PERCENT).int(SALE_PERCENT).min(1, SALE_PERCENT).max(90, SALE_PERCENT).optional(),
    stockQty: z.number(STOCK_COPIES).int(STOCK_COPIES).min(0, STOCK_COPIES).max(MAX_STOCK, STOCK_COPIES).optional(),
  })
  .strict()
  .superRefine((b, ctx) => {
    if ((b.action === 'move' || b.action === 'add') && !b.categoryId) {
      ctx.addIssue({ code: 'custom', path: ['categoryId'], message: 'Choose a category' });
    }
    if (b.action === 'sale' && b.percent == null) {
      ctx.addIssue({ code: 'custom', path: ['percent'], message: SALE_PERCENT });
    }
    if (b.action === 'stock' && b.stockQty == null) {
      ctx.addIssue({ code: 'custom', path: ['stockQty'], message: STOCK_COPIES });
    }
  });

/** A bulk sale's price: `percent` off, rounded down to the rupee; null when nothing would be left to pay. */
export function salePriceFor(pricePaisa: number, percent: number): number | null {
  const sale = Math.floor((pricePaisa * (100 - percent)) / 10_000) * 100;
  return sale > 0 ? sale : null;
}
export type BulkWorksInput = z.infer<typeof bulkWorksSchema>;
/**
 * What happened: books changed, books already as asked, books gone meanwhile; books shown that can't appear on the
 * store after it (no category the store shows, or no edition on sale); for `add`, books left as they were because they
 * have the most extra categories a book takes; for `sale`, `end-sale` and `stock`, books with no editions yet (nothing
 * to set, so not counted as already as asked).
 */
export interface BulkWorksResult {
  changed: number;
  unchanged: number;
  missing: number;
  offStore: number;
  full: number;
  noEditions: number;
}

const editionFields = {
  titleAsPrinted: text(300),
  titleAsPrintedUr: optionalText(300),
  languageCode: language,
  format: z.enum(BOOK_FORMATS),
  publisherId: uuid.nullable(),
  /** Where the shop buys its copies (staff only). A new edition needs one; one saved before suppliers may have none. */
  supplierId: uuid.nullable(),
  /** ISBN-10 or -13, hyphens allowed; stored as ISBN-13 digits. Blank: none (some local editions have none). */
  isbn13: z
    .string()
    .nullable()
    .transform((v, ctx) => {
      if (!v?.trim()) return null;
      const isbn = normalizeIsbn(v);
      if (!isbn) ctx.addIssue({ code: 'custom', message: 'Not a valid ISBN' });
      return isbn;
    })
    .optional(),
  editionStatement: optionalText(200),
  publishedOn: day,
  pages: count(20_000),
  widthMm: count(1_000),
  heightMm: count(1_000),
  weightGrams: count(20_000),
  pricePaisa: paisa,
  salePricePaisa: paisa.nullable(),
  stockQty: z.number().int().min(0).max(MAX_STOCK),
  supply: z.enum(SUPPLIES),
  /** On order: the usual wait shown to shoppers, in days. */
  etaDays: z.number().int().min(0).max(365).nullable(),
  /** Pre-order: the release date shown to shoppers. */
  releaseDate: day,
  isDefault: z.boolean(),
  isActive: z.boolean(),
};

const editionObject = z
  .object({
    ...editionFields,
    salePricePaisa: editionFields.salePricePaisa.default(null),
    stockQty: editionFields.stockQty.default(0),
    supply: editionFields.supply.default('STOCKED'),
    etaDays: editionFields.etaDays.default(null),
    isDefault: editionFields.isDefault.default(false),
    isActive: editionFields.isActive.default(true),
  })
  .strict();
const checkSale = (e: { pricePaisa: number; salePricePaisa: number | null }, ctx: z.RefinementCtx) => {
  const problem = saleProblem(e);
  if (problem) ctx.addIssue({ code: 'custom', path: ['salePricePaisa'], message: problem });
};

/** POST /api/v1/admin/catalog/works/:id/editions: a new edition names its supplier. */
export const editionInputSchema = editionObject
  .extend({ supplierId: z.uuid({ error: 'Choose a supplier' }) })
  .superRefine(checkSale);

/**
 * The editor saving an edition that exists (a PATCH of every field): one added before suppliers were kept can be saved
 * without one.
 */
export const editionEditSchema = editionObject.superRefine(checkSale);

/**
 * PATCH /api/v1/admin/catalog/editions/:id: any subset. A sale price is checked against the edition's price after the
 * change (saleProblem), since a change may send only one of the two.
 */
export const editionPatchSchema = z.object(editionFields).partial().strict();

/**
 * PUT /api/v1/admin/catalog/editions/:id/stock, from the books list: the new count, and the count staff saw (`was`), so
 * a copy an order took meanwhile isn't counted back in.
 */
export const editionStockSchema = z
  .object({ stockQty: editionFields.stockQty, was: z.number().int().min(0).max(MAX_STOCK) })
  .strict();

/** POST /api/v1/admin/catalog/contributors */
export const contributorInputSchema = z
  .object({ name: text(200), nameUr: optionalText(200), aliases: z.array(text(200)).max(20).optional() })
  .strict();

/** POST /api/v1/admin/catalog/publishers */
export const publisherInputSchema = z.object({ name: text(200), nameUr: optionalText(200) }).strict();

const PHONE_MESSAGE = 'Enter a phone number, like 0300 1234567';
const EMAIL_MESSAGE = 'Enter an email address, like name@example.com';
/** Any phone number (a landline, a mobile, one abroad): digits with spaces, +, -, dots and brackets; 7 digits or more. */
const phoneText = z
  .string()
  .trim()
  .max(40, PHONE_MESSAGE)
  .nullable()
  .transform((v) => (v ? v : null))
  .refine((v) => v == null || (/^[0-9+()\-.\s]+$/.test(v) && v.replace(/\D/g, '').length >= 7), PHONE_MESSAGE);
const emailText = z
  .string()
  .trim()
  .max(200, EMAIL_MESSAGE)
  .nullable()
  .transform((v) => (v ? v : null))
  .pipe(z.email({ error: EMAIL_MESSAGE }).nullable());

/**
 * POST /api/v1/admin/catalog/suppliers: from the Suppliers page (with its details) or from an edition in the book
 * editor (a name alone). Staff only: suppliers are never shown on the store.
 */
export const supplierInputSchema = z
  .object({
    name: text(200),
    contactName: optionalText(200),
    phone: phoneText.optional(),
    email: emailText.optional(),
    city: optionalText(100),
    address: optionalText(500),
    notes: optionalText(2000),
  })
  .strict();

/** POST /api/v1/admin/catalog/suppliers/from-publisher: the supplier that is this publisher, made if there is none. */
export const supplierFromPublisherSchema = z.object({ publisherId: uuid }).strict();

/** A web address part staff may type (`literary-fiction`): lower case letters, digits and single hyphens. */
const slugField = z
  .string()
  .trim()
  .toLowerCase()
  .max(80)
  .regex(SLUG_PATTERN, 'Use lower-case letters, digits and hyphens, like literary-fiction')
  .optional();

/**
 * A text an edit must send, even blank (blank: none). A full-record save (PATCH below) that left it out would
 * otherwise wipe it; left out, it is refused instead.
 */
const keptText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((v) => (v ? v : null));
const menuOrder = z
  .number({ error: 'Enter a whole number, like 0 or 10' })
  .int('Enter a whole number, like 0 or 10')
  .min(0, 'Enter 0 or more')
  .max(9999, 'Enter at most 9999');

/**
 * POST and PATCH /api/v1/admin/catalog/categories. Without a slug, one is made from the name. Changing the slug or
 * the parent moves the category, and everything under it, to a new address; the old addresses redirect.
 */
export const categoryInputSchema = z
  .object({
    name: text(100),
    nameUr: optionalText(100),
    slug: slugField,
    parentId: uuid.nullable(),
    sortOrder: menuOrder.default(0),
    isActive: z.boolean().default(true),
  })
  .strict();

/** PATCH …/categories/:id: the whole category, so nothing is reset by being left out. A blank slug keeps the current one. */
export const categoryPatchSchema = categoryInputSchema
  .extend({ nameUr: keptText(100), sortOrder: menuOrder, isActive: z.boolean() })
  .strict();

/**
 * PATCH /api/v1/admin/catalog/contributors/:id: the whole person (a blank Urdu name or bio is none; left out is refused).
 * A new slug moves their page; the old address redirects. A blank slug keeps the current one.
 */
export const contributorPatchSchema = z
  .object({
    name: text(200),
    nameUr: keptText(200),
    slug: slugField,
    bio: keptText(5000),
    /** A few words under their name on their page, like "Novelist and screenwriter". */
    tagline: keptText(120),
    aliases: z.array(text(200)).max(20),
  })
  .strict();

/** PATCH /api/v1/admin/catalog/publishers/:id. */
export const publisherPatchSchema = z.object({ name: text(200), nameUr: keptText(200), slug: slugField }).strict();

/** PATCH /api/v1/admin/catalog/suppliers/:id: the whole supplier (a blank detail is none; one left out is refused). */
export const supplierPatchSchema = z
  .object({
    name: text(200),
    contactName: keptText(200),
    phone: phoneText,
    email: emailText,
    city: keptText(100),
    address: keptText(500),
    notes: keptText(2000),
  })
  .strict();

/** GET …/contributors/list, …/publishers/list and …/suppliers/list: everyone, or those matching `q`, a page at a time. */
export const directoryQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).max(500).default(1),
});

/** GET …/contributors/list: the directory, or only the people their page is missing a photo or a bio for. */
export const peopleQuerySchema = directoryQuerySchema.extend({ missing: z.enum(['photo', 'bio']).optional() });

export type CategoryInput = z.infer<typeof categoryInputSchema>;
export type CategoryPatch = z.infer<typeof categoryPatchSchema>;
export type ContributorPatch = z.infer<typeof contributorPatchSchema>;
export type PublisherPatch = z.infer<typeof publisherPatchSchema>;
export type SupplierInput = z.infer<typeof supplierInputSchema>;
export type SupplierPatch = z.infer<typeof supplierPatchSchema>;
export type DirectoryQuery = z.infer<typeof directoryQuerySchema>;
export type PeopleQuery = z.infer<typeof peopleQuerySchema>;

/** Cover images: the public `covers` bucket's own limits, checked by the admin before uploading and by the API. */
export const COVER_MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_COVER_BYTES = 5 * 1024 * 1024;
export const COVER_TOO_LARGE = 'Covers can be up to 5 MB. Save it smaller and try again.';
/** An author's photo: the same bucket, types and size as covers. */
export const PHOTO_TOO_LARGE = 'Photos can be up to 5 MB. Save it smaller and try again.';

/** Copies at or below which a kept-in-stock edition counts as low (the list's `stock=low` filter and its label). */
export const LOW_STOCK = 5;

/** GET /api/v1/admin/catalog/works: every book, hidden ones included, newest first. */
export const adminWorksQuerySchema = z.object({
  /** Title (English or Urdu), author, or ISBN. */
  q: z.string().trim().min(1).max(100).optional(),
  status: z.enum(['all', 'active', 'hidden']).default('all'),
  /** `low`: an active stocked edition with 1–5 copies; `out`: one with none. */
  stock: z.enum(['any', 'low', 'out']).default('any'),
  /** Books with an edition from this supplier, or (`none`) with an edition that has no supplier yet. */
  supplier: z.union([z.uuid(), z.literal('none')]).optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

/** GET …/contributors?q= and …/publishers?q=: lookups for the editor. */
export const lookupQuerySchema = z.object({ q: z.string().trim().min(1).max(100) });

/** PUT …/editions/:id/video: Look inside's flip-through video, a YouTube link (look-inside.ts), or null (or blank). */
export const editionVideoSchema = z
  .object({
    videoUrl: z
      .string()
      .trim()
      .max(500)
      .nullable()
      .transform((link, ctx) => {
        if (!link) return null;
        const video = youtubeVideo(link);
        if (video) return videoLink(video);
        ctx.addIssue({ code: 'custom', message: VIDEO_LINK_PROBLEM });
        return z.NEVER;
      }),
  })
  .strict();

/** PATCH …/editions/:id/pages/:pageId: a sample page's caption, or none. */
export const samplePagePatchSchema = z
  .object({
    caption: z
      .string()
      .trim()
      .max(MAX_CAPTION_LENGTH)
      .nullable()
      .transform((v) => v || null),
  })
  .strict();

/** PUT …/editions/:id/pages/order: every one of the edition's sample pages, once, in the new order. */
export const samplePagesOrderSchema = z
  .object({
    ids: z
      .array(uuid)
      .min(1)
      .max(MAX_SAMPLE_PAGES)
      .refine((ids) => new Set(ids).size === ids.length, 'Each page goes in once.'),
  })
  .strict();

export type WorkInput = z.infer<typeof workInputSchema>;
export type WorkPatch = z.infer<typeof workPatchSchema>;
export type EditionInput = z.infer<typeof editionInputSchema>;
export type EditionPatch = z.infer<typeof editionPatchSchema>;
export type AdminWorksQuery = z.infer<typeof adminWorksQuerySchema>;
export type EditionStock = z.infer<typeof editionStockSchema>;

// Response shapes of the admin catalog API.

export interface AdminEdition {
  id: string;
  titleAsPrinted: string;
  titleAsPrintedUr: string | null;
  languageCode: string;
  format: (typeof BOOK_FORMATS)[number];
  publisher: { id: string; name: string } | null;
  /** Staff only. Null for an edition added before suppliers were kept. */
  supplier: { id: string; name: string } | null;
  isbn13: string | null;
  editionStatement: string | null;
  /** YYYY-MM-DD. */
  publishedOn: string | null;
  pages: number | null;
  widthMm: number | null;
  heightMm: number | null;
  weightGrams: number | null;
  coverPath: string | null;
  /** Look inside: the flip-through video (a YouTube link), and the sample pages in order. */
  videoUrl: string | null;
  samplePages: SamplePage[];
  pricePaisa: number;
  salePricePaisa: number | null;
  stockQty: number;
  supply: (typeof SUPPLIES)[number];
  etaDays: number | null;
  /** YYYY-MM-DD. */
  releaseDate: string | null;
  isDefault: boolean;
  isActive: boolean;
}

/** GET /api/v1/admin/catalog/works/:id, and the answer to every change to a book. */
export interface AdminWork {
  id: string;
  slug: string;
  title: string;
  titleUr: string | null;
  originalLanguage: string;
  description: string | null;
  isActive: boolean;
  /** Typed by staff from Goodreads; null for none. */
  goodreads: GoodreadsRating | null;
  createdAt: string;
  updatedAt: string;
  contributors: { id: string; slug: string; name: string; role: (typeof CONTRIBUTOR_ROLES)[number] }[];
  categories: {
    primary: { id: string; path: string; name: string } | null;
    others: { id: string; path: string; name: string }[];
  };
  editions: AdminEdition[];
}

/** One row of GET /api/v1/admin/catalog/works. */
export interface AdminWorkSummary {
  id: string;
  slug: string;
  title: string;
  titleUr: string | null;
  isActive: boolean;
  authors: { id: string; name: string }[];
  /** The default edition's cover, or else the first edition's that has one. */
  coverPath: string | null;
  /** The primary category's names from the top (`['Non-fiction', 'Self-help']`); null without one. */
  category: string[] | null;
  editions: Pick<
    AdminEdition,
    | 'id'
    | 'publisher'
    | 'supplier'
    | 'format'
    | 'languageCode'
    | 'isbn13'
    | 'pricePaisa'
    | 'salePricePaisa'
    | 'stockQty'
    | 'supply'
    | 'isActive'
    | 'isDefault'
  >[];
}

export interface AdminWorkList {
  items: AdminWorkSummary[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

/** One row of GET /api/v1/admin/catalog/categories: every category, hidden ones included, depth first. */
export interface AdminCategory {
  id: string;
  parentId: string | null;
  /** `fiction/classics`. */
  path: string;
  name: string;
  nameUr: string | null;
  /** 0 for a top-level category. */
  depth: number;
  isActive: boolean;
  /** The last part of the path. */
  slug: string;
  sortOrder: number;
  /** Books listed in this category itself (not those below it). */
  workCount: number;
  /** Books in this category or below it, each counted once. */
  totalCount: number;
}

/** A person, in the admin's list and editor (…/contributors/list, …/contributors/:id). */
export interface AdminContributor extends AdminLookupItem {
  bio: string | null;
  /** A few words under their name on their page. */
  tagline: string | null;
  /** Their photo in the covers bucket; null for none (their page shows initials). */
  photoPath: string | null;
  aliases: string[];
  /** Books and editions crediting them, in any role. */
  workCount: number;
}

/** GET …/contributors/:id: the person, and whether the store has a page for them (a visible book as author). */
export interface AdminContributorDetail extends AdminContributor {
  hasStorePage: boolean;
}

/** A publisher, in the admin's list and editor (…/publishers/list, …/publishers/:id). */
export interface AdminPublisher extends AdminLookupItem {
  editionCount: number;
}

/** A supplier, in the admin's list and editor (…/suppliers/list, …/suppliers/:id). Staff only. */
export interface AdminSupplier {
  id: string;
  name: string;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  city: string | null;
  address: string | null;
  notes: string | null;
  /** When the supplier is a publisher: that publisher. */
  publisher: { id: string; name: string } | null;
  /** Editions bought from them. */
  editionCount: number;
}

/** A supplier in the editor's lookups and the books list's filter (GET …/suppliers?q=, …/suppliers/options). */
export interface AdminSupplierOption {
  id: string;
  name: string;
}

/** A page of the admin's lists of people, publishers or suppliers, alphabetical (50 a page). */
export interface AdminDirectory<T> {
  items: T[];
  total: number;
  page: number;
  pageCount: number;
}

/** A person or publisher from the editor's lookups (GET …/contributors?q=, …/publishers?q=), or just added. */
export interface AdminLookupItem {
  id: string;
  slug: string;
  name: string;
  nameUr: string | null;
}
