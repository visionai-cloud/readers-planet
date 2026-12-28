import { paisaToRupees, parseRupeesToPaisa } from '@rp/shared';
import type { BookFormat, ContributorRole, Supply } from '@rp/shared/catalog';
import {
  adminWorksQuerySchema,
  COVER_MEDIA_TYPES,
  COVER_TOO_LARGE,
  MAX_COVER_BYTES,
  LOW_STOCK,
  type BulkWorkAction,
  type BulkWorksResult,
  MAX_EXTRA_CATEGORIES,
  MAX_STOCK,
  type AdminCategory,
  editionEditSchema,
  editionInputSchema,
  workInputSchema,
  type AdminEdition,
  type AdminWork,
  type AdminWorksQuery,
  type EditionInput,
  type WorkInput,
} from '@rp/shared/catalog-admin';
import { editionLabel, languageName } from './edition';
import type { SearchParams } from './listing';
import type { BadgeTone } from './admin-orders';
import type { StockTone } from './stock';

// The admin's books screens: list addresses, edition status, and the book and edition forms (strings in, the API's
// request shapes out). Validation is the API's own schemas (@rp/shared/catalog-admin), with messages for people.

export const BOOKS_PATH = '/admin/books';
/** A book's editor; with an edition, its panel opens straight away. */
export const bookEditHref = (id: string, editionId?: string) =>
  `${BOOKS_PATH}/${id}` + (editionId ? `?${new URLSearchParams({ edition: editionId })}` : '');

const LIST_DEFAULTS = adminWorksQuerySchema.parse({});

/** The list's query from the address bar. Each malformed value falls back to its default on its own. */
export function parseBooksQuery(params: SearchParams): AdminWorksQuery {
  const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined);
  const field = <K extends keyof AdminWorksQuery>(key: K): Partial<AdminWorksQuery> => {
    const shape = adminWorksQuerySchema.shape[key];
    const parsed = shape.safeParse(one(params[key]));
    return parsed.success && parsed.data !== undefined ? { [key]: parsed.data } : {};
  };
  return {
    ...LIST_DEFAULTS,
    ...field('q'),
    ...field('status'),
    ...field('stock'),
    ...field('supplier'),
    ...field('page'),
  };
}

/** `q=…&status=…`, leaving defaults out, in a fixed order. */
function listQuery(q: Partial<AdminWorksQuery>): string {
  const params = new URLSearchParams();
  if (q.q) params.set('q', q.q);
  for (const key of ['status', 'stock', 'supplier', 'page', 'pageSize'] as const) {
    const value = q[key];
    if (value !== undefined && value !== LIST_DEFAULTS[key]) params.set(key, String(value));
  }
  const s = params.toString();
  return s ? `?${s}` : '';
}

export const booksHref = (q: Partial<AdminWorksQuery>) => BOOKS_PATH + listQuery(q);
export const booksApiPath = (q: AdminWorksQuery) => 'v1/admin/catalog/works' + listQuery(q);

/**
 * An edition's state as the books list's pill (design: admin books.html): a word or two, since the count sits beside
 * it in its own column.
 */
export function editionBadge(e: Pick<AdminEdition, 'isActive' | 'stockQty' | 'supply'>): {
  label: string;
  tone: BadgeTone;
} {
  if (!e.isActive) return { label: 'Hidden', tone: 'neutral' };
  if (e.stockQty > 0) {
    return e.stockQty <= LOW_STOCK && e.supply === 'STOCKED'
      ? { label: 'Low', tone: 'warn' }
      : { label: 'In stock', tone: 'ok' };
  }
  switch (e.supply) {
    case 'ON_ORDER':
      return { label: 'On order', tone: 'info' };
    case 'PREORDER':
      return { label: 'Pre-order', tone: 'info' };
    case 'OUT_OF_PRINT':
      return { label: 'Out of print', tone: 'neutral' };
    case 'STOCKED':
      return { label: 'Out of stock', tone: 'bad' };
  }
}

/** A stock count typed in the books list: a whole number of copies up to the API's limit, or null. */
export function parseStock(value: string): number | null {
  const v = value.trim();
  if (!/^\d{1,7}$/.test(v)) return null;
  const n = Number(v);
  return n <= MAX_STOCK ? n : null;
}

/** The books list's stock field: the count the page last gave, one it already has, the count saved on, what's typed. */
export interface StockField {
  shown: number;
  known: number | null;
  was: number;
  value: string;
}

/**
 * The field when the page brings a stock count (after any save on the page). A new count goes in the box, unless it is
 * the one the field already has (its own save, or a refused save's current count) coming back: then what was typed
 * since stays. Either way the known count is used up, so a stale refresh followed by the current one ends on the
 * server's count, and a later change back to that count still shows.
 */
export function stockFromServer(f: StockField, stockQty: number): StockField {
  if (stockQty === f.shown) return f;
  if (stockQty === f.known) return { ...f, shown: stockQty, known: null };
  return { shown: stockQty, known: null, was: stockQty, value: String(stockQty) };
}

/** An edition's state in the admin's tables: what staff act on (hidden, low, out), worded, with a tone. */
export function editionState(e: Pick<AdminEdition, 'isActive' | 'stockQty' | 'supply'>): {
  label: string;
  tone: StockTone;
} {
  if (!e.isActive) return { label: 'Hidden', tone: 'out' };
  // Low as the list's stock filter counts it: only editions kept in stock are restocked by staff.
  if (e.stockQty > 0 && e.stockQty <= LOW_STOCK && e.supply === 'STOCKED') {
    return { label: `Low: ${e.stockQty} left`, tone: 'warn' };
  }
  if (e.stockQty > 0) return { label: `${e.stockQty} in stock`, tone: 'ok' };
  switch (e.supply) {
    case 'ON_ORDER':
      return { label: 'On order', tone: 'warn' };
    case 'PREORDER':
      return { label: 'Pre-order', tone: 'pre' };
    case 'OUT_OF_PRINT':
      return { label: 'Out of print', tone: 'out' };
    case 'STOCKED':
      return { label: 'Out of stock', tone: 'out' };
  }
}

/** The API's `issues` (`body.isbn13`, `body.contributors.1.contributorId`) as one message per top-level field. */
export function fieldErrors(issues: { path: string; message: string }[] | undefined): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of issues ?? []) {
    const field = issue.path.replace(/^(?:body|query|params)\./, '').split('.')[0]!;
    errors[field] ??= issue.message;
  }
  return errors;
}

type Issue = { path: PropertyKey[]; code: string; message: string };

/**
 * Schema issues as messages on form fields: our own rules (`custom`) keep their wording, the rest get the field's
 * message. `rename` maps request fields to form fields (pricePaisa → price); fields already in `errors` keep theirs.
 */
function issuesToErrors(
  issues: Issue[],
  messages: Record<string, string>,
  errors: Record<string, string>,
  rename: Record<string, string> = {},
) {
  for (const issue of issues) {
    const key = String(issue.path[0] ?? '');
    const field = rename[key] ?? key;
    errors[field] ??= issue.code === 'custom' ? issue.message : (messages[field] ?? 'Check this value');
  }
  return errors;
}

// Languages the store mostly sells, first; a book's own code is kept when it isn't one of them.
/**
 * "Fiction › Classics", with "(hidden)" for a category the store doesn't show: one switched off, or under one that is.
 * Stops at a missing parent or a loop.
 */
export function categoryLabel(c: AdminCategory, byId: Map<string, AdminCategory>): string {
  const names: string[] = [];
  const seen = new Set<string>();
  let hidden = false;
  for (
    let at: AdminCategory | undefined = c;
    at && !seen.has(at.id);
    at = at.parentId ? byId.get(at.parentId) : undefined
  ) {
    seen.add(at.id);
    names.unshift(at.name);
    hidden ||= !at.isActive;
  }
  return names.join(' › ') + (hidden ? ' (hidden)' : '');
}

const LANGUAGES = ['en', 'ur', 'ar', 'fa', 'pa', 'sd', 'ps', 'hi'];

export function languageOptions(current: string): { code: string; name: string }[] {
  const codes = LANGUAGES.includes(current) ? LANGUAGES : [...LANGUAGES, current];
  return codes.map((code) => ({ code, name: languageName(code) }));
}

// Other names some systems give JPEG and PNG files.
const COVER_ALIASES = ['image/pjpeg', 'image/jpg', 'image/x-png'];

/** The content type to upload a cover with: its own when it's one of ours, else plain bytes (the API reads the type). */
export function coverContentType(type: string): string {
  return (COVER_MEDIA_TYPES as readonly string[]).includes(type) ? type : 'application/octet-stream';
}

/**
 * Why a chosen cover file can't be uploaded, or null. A file of unknown type (some systems have no WebP type) goes
 * up anyway: the API reads the type from the file itself.
 */
export function coverFileProblem(
  file: { type: string; size: number },
  tooLarge: string = COVER_TOO_LARGE,
): string | null {
  if (file.type && coverContentType(file.type) === 'application/octet-stream' && !COVER_ALIASES.includes(file.type)) {
    return 'Choose a JPEG, PNG or WebP image.';
  }
  if (file.size > MAX_COVER_BYTES) return tooLarge;
  return null;
}

// The book form.

export interface WorkForm {
  title: string;
  titleUr: string;
  /** Blank on a new book: the API makes one from the title. */
  slug: string;
  originalLanguage: string;
  description: string;
  isActive: boolean;
  /** In display order. */
  contributors: { id: string; name: string; role: ContributorRole }[];
  /** Category id, or blank for none yet. */
  primaryCategory: string;
  otherCategories: string[];
  /** As Goodreads shows them: `4.27` and `48,210`; both blank for none. */
  goodreadsRating: string;
  goodreadsCount: string;
}

export function workToForm(work: AdminWork | undefined): WorkForm {
  return {
    title: work?.title ?? '',
    titleUr: work?.titleUr ?? '',
    slug: work?.slug ?? '',
    originalLanguage: work?.originalLanguage ?? 'en',
    description: work?.description ?? '',
    isActive: work?.isActive ?? true,
    contributors: work?.contributors.map(({ id, name, role }) => ({ id, name, role })) ?? [],
    primaryCategory: work?.categories.primary?.id ?? '',
    otherCategories: work?.categories.others.map((c) => c.id) ?? [],
    goodreadsRating: work?.goodreads ? (work.goodreads.rating / 100).toFixed(2) : '',
    goodreadsCount: work?.goodreads ? String(work.goodreads.count) : '',
  };
}

/** `4.27` → 427 hundredths, read from the digits (no floats); null when it isn't a rating from 0 to 5. */
function hundredths(text: string): number | null {
  const m = /^(\d)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!m) return null;
  const value = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  return value <= 500 ? value : null;
}

function goodreadsFromForm(
  form: WorkForm,
): { ok: true; goodreads: { rating: number; count: number } | null } | { ok: false; errors: Record<string, string> } {
  const rating = form.goodreadsRating.trim();
  const count = form.goodreadsCount.replace(/[,\s]/g, '');
  if (!rating && !count) return { ok: true, goodreads: null };
  const errors: Record<string, string> = {};
  const value = hundredths(rating);
  if (rating && value == null)
    errors.goodreadsRating = 'Enter the rating as Goodreads shows it, from 0 to 5, like 4.27';
  if (!rating) errors.goodreadsRating = 'Enter the rating, or clear the number of ratings too';
  if (!count) errors.goodreadsCount = 'Enter how many ratings, or clear the rating too';
  else if (!/^\d{1,9}$/.test(count) || Number(count) < 1) errors.goodreadsCount = 'Enter how many ratings, like 48,210';
  return Object.keys(errors).length
    ? { ok: false, errors }
    : { ok: true, goodreads: { rating: value!, count: Number(count) } };
}

const WORK_MESSAGES: Record<string, string> = {
  title: 'Enter the title',
  titleUr: 'Keep the Urdu title under 300 characters',
  slug: 'Use lowercase letters, numbers and hyphens, like atomic-habits',
  originalLanguage: 'Choose a language',
  description: 'Keep the description under 10,000 characters',
  contributors: 'Check the people listed',
  categories: 'Check the categories',
};

export type FormResult<T> = { ok: true; data: T } | { ok: false; errors: Record<string, string> };

/** The book form as the API's request (POST, or a PATCH of every field), or the form's errors. */
export function workFromForm(form: WorkForm): FormResult<WorkInput> {
  // Without a main category the API stores none at all, so other categories would be dropped.
  if (!form.primaryCategory && form.otherCategories.length) {
    return { ok: false, errors: { primaryCategory: 'Choose a main category first' } };
  }
  const rated = goodreadsFromForm(form);
  if (!rated.ok) return rated;
  const slug = form.slug.trim();
  const parsed = workInputSchema.safeParse({
    title: form.title,
    titleUr: form.titleUr,
    ...(slug ? { slug } : {}),
    originalLanguage: form.originalLanguage,
    description: form.description,
    isActive: form.isActive,
    contributors: form.contributors.map((c) => ({ contributorId: c.id, role: c.role })),
    categories: form.primaryCategory
      ? { primary: form.primaryCategory, others: form.otherCategories.filter((id) => id !== form.primaryCategory) }
      : null,
    goodreads: rated.goodreads,
  });
  if (parsed.success) return { ok: true, data: parsed.data };
  return { ok: false, errors: issuesToErrors(parsed.error.issues, WORK_MESSAGES, {}) };
}

// The edition form.

export interface EditionForm {
  titleAsPrinted: string;
  titleAsPrintedUr: string;
  languageCode: string;
  format: BookFormat;
  publisher: { id: string; name: string } | null;
  /** Where the shop buys it (staff only); a new edition needs one. */
  supplier: { id: string; name: string } | null;
  isbn13: string;
  editionStatement: string;
  /** YYYY-MM-DD, as a date input gives it; blank for none. */
  publishedOn: string;
  pages: string;
  widthMm: string;
  heightMm: string;
  weightGrams: string;
  /** Rupees, as typed (`1,095`, `Rs 1095.50`). */
  price: string;
  salePrice: string;
  stockQty: string;
  supply: Supply;
  etaDays: string;
  releaseDate: string;
  isActive: boolean;
  /** Ticked on the default edition; ticking it on another moves the default there. */
  makeDefault: boolean;
}

const text = (n: number | null | undefined) => (n == null ? '' : String(n));

/** An edition as form values; a new one starts from the book's titles and language. */
export function editionToForm(
  e: AdminEdition | undefined,
  work?: Pick<AdminWork, 'title' | 'titleUr' | 'originalLanguage'>,
): EditionForm {
  return {
    titleAsPrinted: e?.titleAsPrinted ?? work?.title ?? '',
    titleAsPrintedUr: e?.titleAsPrintedUr ?? work?.titleUr ?? '',
    languageCode: e?.languageCode ?? work?.originalLanguage ?? 'en',
    format: e?.format ?? 'PAPERBACK',
    publisher: e?.publisher ?? null,
    supplier: e?.supplier ?? null,
    isbn13: e?.isbn13 ?? '',
    editionStatement: e?.editionStatement ?? '',
    publishedOn: e?.publishedOn ?? '',
    pages: text(e?.pages),
    widthMm: text(e?.widthMm),
    heightMm: text(e?.heightMm),
    weightGrams: text(e?.weightGrams),
    price: e ? paisaToRupees(e.pricePaisa) : '',
    salePrice: e?.salePricePaisa == null ? '' : paisaToRupees(e.salePricePaisa),
    stockQty: text(e?.stockQty ?? 0),
    supply: e?.supply ?? 'STOCKED',
    etaDays: text(e?.etaDays),
    releaseDate: e?.releaseDate ?? '',
    isActive: e?.isActive ?? true,
    makeDefault: e?.isDefault ?? false,
  };
}

const EDITION_MESSAGES: Record<string, string> = {
  titleAsPrinted: 'Enter the title as printed',
  titleAsPrintedUr: 'Keep the Urdu title under 300 characters',
  languageCode: 'Choose a language',
  format: 'Choose a format',
  editionStatement: 'Keep this under 200 characters',
  publishedOn: 'Enter a date',
  pages: 'Enter a number from 1 to 20,000',
  widthMm: 'Enter millimetres, from 1 to 1,000',
  heightMm: 'Enter millimetres, from 1 to 1,000',
  weightGrams: 'Enter grams, from 1 to 20,000',
  price: 'Enter an amount up to Rs 1,000,000',
  salePrice: 'Enter an amount up to Rs 1,000,000',
  stockQty: 'Enter a number of copies',
  supply: 'Choose how this edition is supplied',
  etaDays: 'Enter a number of days, up to 365',
  releaseDate: 'Enter a date',
  supplier: 'Choose a supplier',
};
const EDITION_FIELDS: Record<string, string> = {
  pricePaisa: 'price',
  salePricePaisa: 'salePrice',
  publisherId: 'publisher',
  supplierId: 'supplier',
};

/** The API's errors on an edition request (pricePaisa…) as errors on the form's fields (price…). */
export function editionFieldErrors(errors: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(errors).map(([field, message]) => [EDITION_FIELDS[field] ?? field, message]),
  );
}

/**
 * Without `isDefault: false`: a default moves by making another edition the default, never by unticking one. The
 * supplier is null only for an edition added before suppliers were kept.
 */
export type EditionRequest = Omit<EditionInput, 'isDefault' | 'supplierId'> & {
  isDefault?: true;
  supplierId: string | null;
};

/**
 * The edition form as the API's request (POST, or a PATCH of every field), or the form's errors. A new edition
 * (`isNew`) needs its supplier; one added before suppliers were kept saves without.
 */
export function editionFromForm(form: EditionForm, isNew = false): FormResult<EditionRequest> {
  const errors: Record<string, string> = {};
  const money = (field: 'price' | 'salePrice', required: boolean) => {
    const value = form[field].trim();
    if (!value) {
      if (required) errors[field] = 'Enter the price';
      return null;
    }
    const paisa = parseRupeesToPaisa(value);
    if (paisa == null) errors[field] = 'Enter an amount in rupees, like 1,095';
    return paisa;
  };
  const whole = (field: 'pages' | 'widthMm' | 'heightMm' | 'weightGrams' | 'stockQty' | 'etaDays') => {
    const value = form[field].trim();
    if (!value) return null;
    if (!/^\d+$/.test(value)) {
      errors[field] = 'Enter a whole number';
      return null;
    }
    return Number(value);
  };
  const pricePaisa = money('price', true);
  const salePricePaisa = money('salePrice', false);
  // Only read for "ordered in": the field is hidden otherwise, and a hidden mistake must not block the save.
  const etaDays = form.supply === 'ON_ORDER' ? whole('etaDays') : null;

  const parsed = (isNew ? editionInputSchema : editionEditSchema).safeParse({
    titleAsPrinted: form.titleAsPrinted,
    titleAsPrintedUr: form.titleAsPrintedUr,
    languageCode: form.languageCode,
    format: form.format,
    publisherId: form.publisher?.id ?? null,
    supplierId: form.supplier?.id ?? null,
    isbn13: form.isbn13,
    editionStatement: form.editionStatement,
    publishedOn: form.publishedOn || null,
    pages: whole('pages'),
    widthMm: whole('widthMm'),
    heightMm: whole('heightMm'),
    weightGrams: whole('weightGrams'),
    // A price that didn't parse is reported above; leaving it out keeps the sale check from running on a guess.
    ...(pricePaisa == null ? {} : { pricePaisa }),
    salePricePaisa,
    stockQty: whole('stockQty') ?? 0,
    supply: form.supply,
    etaDays,
    releaseDate: form.supply === 'PREORDER' ? form.releaseDate || null : null,
    isActive: form.isActive,
    isDefault: form.makeDefault,
  });
  if (!parsed.success || Object.keys(errors).length) {
    return {
      ok: false,
      errors: issuesToErrors(parsed.success ? [] : parsed.error.issues, EDITION_MESSAGES, errors, EDITION_FIELDS),
    };
  }
  const { isDefault, ...rest } = parsed.data;
  return { ok: true, data: isDefault ? { ...rest, isDefault: true } : rest };
}

/**
 * The book editor's Data check (design: book-edit.html): whether shoppers can see the book, and what its editions and
 * description are missing, each named with the edition it's missing from. `ok: false` lines need staff.
 */
export function dataCheck(work: AdminWork): { ok: boolean; text: string }[] {
  const shown = work.editions.filter((e) => e.isActive);
  const visibility = !work.isActive
    ? { ok: false, text: 'Hidden from the store' }
    : !work.categories.primary
      ? { ok: false, text: 'Not on the store: it needs a main category' }
      : shown.length === 0
        ? { ok: false, text: 'Not on the store: it needs an edition shown on the store' }
        : { ok: true, text: 'Shown on the store' };
  // Editions sharing a format and language are told apart by publisher, else by their place in the list.
  const label = (e: AdminEdition) => editionLabel(e.format, e.languageCode) || 'An edition';
  const tally = (key: (e: AdminEdition) => string) => {
    const n = new Map<string, number>();
    for (const e of work.editions) n.set(key(e), (n.get(key(e)) ?? 0) + 1);
    return (e: AdminEdition) => n.get(key(e)) ?? 0;
  };
  const sameLabel = tally(label);
  const samePublisher = tally((e) => `${label(e)}\n${e.publisher?.id ?? ''}`);
  const name = (e: AdminEdition) =>
    sameLabel(e) === 1
      ? label(e)
      : e.publisher && samePublisher(e) === 1
        ? `${label(e)} (${e.publisher.name})`
        : `${label(e)} (edition ${work.editions.indexOf(e) + 1})`;
  const each = (missing: (e: AdminEdition) => boolean, all: string, one: (label: string) => string) => {
    const lacking = work.editions.filter(missing);
    return lacking.length === 0 ? [{ ok: true, text: all }] : lacking.map((e) => ({ ok: false, text: one(name(e)) }));
  };
  return [
    visibility,
    ...each(
      (e) => !e.isbn13,
      'Every edition has an ISBN',
      (e) => `${e} has no ISBN`,
    ),
    ...each(
      (e) => !e.coverPath,
      'Every edition has a cover',
      (e) => `${e} has no cover (a drawn one shows)`,
    ),
    ...each(
      (e) => e.weightGrams == null,
      'Every edition has its weight',
      (e) => `${e} has no weight: delivery counts it as 500 g`,
    ),
    ...each(
      (e) => e.pages == null,
      'Every edition has its pages',
      (e) => `${e} has no page count`,
    ),
    work.description?.trim() ? { ok: true, text: 'Has a description' } : { ok: false, text: 'No description' },
  ];
}

const books = (n: number) => (n === 0 ? 'No books' : n === 1 ? '1 book' : `${n} books`);
const DONE: Record<BulkWorkAction, (detail: string) => [string, string]> = {
  hide: () => ['hidden from the store', 'already were'],
  show: () => ['shown on the store', 'already were'],
  move: (c) => [`moved to ${c}`, 'already had it as their main category'],
  add: (c) => [`added to ${c}`, 'were already in it'],
  sale: (off) => [`put on sale at ${off} off`, 'already were'],
  'end-sale': () => ['taken off sale', 'weren’t on sale'],
  stock: (copies) => [`set to ${copies} in stock`, 'already had that many'],
};

/** `0 copies`, `1 copy`, `5 copies`. */
export const copiesLabel = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'copy' : 'copies'}`;

/**
 * What the bulk bar asks before Set stock: how many copies each edition gets, and how many of the books ticked have
 * more than one edition (each gets the same number).
 */
export function bulkStockQuestion({ books: n, several, copies }: { books: number; several: number; copies: number }) {
  const ask = `Set the stock of ${books(n)} to ${copiesLabel(copies)}?`;
  if (several === 0) return ask;
  const who = n === 1 ? 'It has' : `${several} of them ${several === 1 ? 'has' : 'have'}`;
  return `${ask} ${who} more than one edition: each edition gets ${copiesLabel(copies)}.`;
}

/**
 * What the bulk bar says it did: `3 books moved to History. 1 already had it as its main category.` `detail`: the
 * category's name, a sale's percentage (`15%`), or the copies set (`5 copies`).
 */
export function bulkMessage(action: BulkWorkAction, r: BulkWorksResult, detail = ''): string {
  const [done, already] = DONE[action](detail);
  const one = (text: string) =>
    text
      .replace('already were', 'already was')
      .replace('were already in it', 'was already in it')
      .replace('weren’t on sale', 'wasn’t on sale')
      .replace('their main category', 'its main category');
  return [
    `${books(r.changed)} ${done}.`,
    r.unchanged ? `${r.unchanged} ${r.unchanged === 1 ? one(already) : already}.` : '',
    r.full
      ? `${r.full} already ${r.full === 1 ? 'has' : 'have'} ${MAX_EXTRA_CATEGORIES} extra categories, the most a book takes.`
      : '',
    r.offStore
      ? `${r.offStore} can’t appear ${action === 'show' ? 'on it' : 'on the store now'}: no category the store shows, or no edition on sale.`
      : '',
    r.noEditions ? `${r.noEditions} ${r.noEditions === 1 ? 'has' : 'have'} no editions yet.` : '',
    r.missing ? `${books(r.missing)} ${r.missing === 1 ? 'was' : 'were'} deleted meanwhile.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}
