// Print on demand: the choices a customer makes, the rates staff set, and the price, the same in the browser's
// calculator and on the server. Money in integer paisa; every price is rounded to whole rupees, as shops quote it.
import { z } from 'zod';
import { normalizePakistaniMobile } from './phone';

const option = <T extends string>(value: T, label: string, note: string) => ({ value, label, note });

export const PRINT_SIZES = [
  option('A5', 'A5', '148 × 210 mm, novels'),
  option('6x9', '6 × 9 in', '152 × 229 mm'),
  option('B5', 'B5', '176 × 250 mm'),
  option('A4', 'A4', '210 × 297 mm, theses'),
] as const;
export const BINDINGS = [
  option('paperback', 'Paperback', 'Glued, soft cover'),
  option('hardcover', 'Hardcover', 'Case bound'),
  option('spiral', 'Spiral', 'Lies flat'),
] as const;
export const INTERIORS = [
  option('bw', 'Black and white', 'Text and line drawings'),
  option('std', 'Standard colour', 'Charts and diagrams'),
  option('prem', 'Premium colour', 'Photos and picture books'),
] as const;
export const PAPERS = [
  option('70w', '70 gsm white', 'Lighter'),
  option('80w', '80 gsm white', 'Standard'),
  option('80c', '80 gsm cream', 'Easier on the eyes'),
] as const;
export const FINISHES = [option('matte', 'Matte', 'No glare'), option('gloss', 'Gloss', 'Bright colours')] as const;

type Values<T extends readonly { value: string }[]> = T[number]['value'];
export type PrintSize = Values<typeof PRINT_SIZES>;
export type Binding = Values<typeof BINDINGS>;
export type Interior = Values<typeof INTERIORS>;
export type Paper = Values<typeof PAPERS>;
export type Finish = Values<typeof FINISHES>;

const values = <T extends readonly { value: string }[]>(list: T) => list.map((o) => o.value) as Values<T>[];
const enumOf = <T extends readonly { value: string }[]>(list: T) => z.enum(values(list) as [Values<T>, ...Values<T>[]]);

const paisa = z.number().int().min(0).max(100_000_000);
/** A price per page, or null where that paper isn't offered with that inside (cream paper for colour, say). */
const perPage = z.object({ '70w': paisa.nullable(), '80w': paisa.nullable(), '80c': paisa.nullable() });
/** A size's multiplier on the page price, in thousandths (1000 = ×1). */
const multiplier = z.number().int().min(100).max(10_000);
/** The fewest and most pages a binding holds, inclusive. */
const pageLimit = z
  .tuple([z.number().int().min(4).max(2000), z.number().int().min(4).max(2000)])
  .refine(([min, max]) => min <= max, 'The fewest pages must be no more than the most');

/** PUT /api/v1/admin/print/settings: the rates. Every price in paisa. */
export const printRatesSchema = z.object({
  perPage: z.object({ bw: perPage, std: perPage, prem: perPage }),
  size: z.object({ A5: multiplier, '6x9': multiplier, B5: multiplier, A4: multiplier }),
  binding: z.object({ paperback: paisa, hardcover: paisa, spiral: paisa }),
  finish: z.object({ matte: paisa, gloss: paisa }),
  limits: z.object({ paperback: pageLimit, hardcover: pageLimit, spiral: pageLimit }),
  /** From this many copies, this percent off; ascending. */
  discounts: z
    .array(z.object({ from: z.number().int().min(2).max(1000), percent: z.number().int().min(1).max(90) }))
    .max(5)
    .refine((d) => d.every((t, i) => i === 0 || t.from > d[i - 1]!.from), 'List the discounts from fewest copies up'),
});
export type PrintRates = z.infer<typeof printRatesSchema>;

/** What the customer chooses. */
export const printSpecSchema = z.object({
  pages: z.number().int().min(1).max(2000),
  size: enumOf(PRINT_SIZES),
  binding: enumOf(BINDINGS),
  interior: enumOf(INTERIORS),
  paper: enumOf(PAPERS),
  finish: enumOf(FINISHES),
  copies: z.number().int().min(1, 'Print at least 1 copy').max(1000, 'For more than 1,000 copies, message us'),
});
export type PrintSpec = z.infer<typeof printSpecSchema>;

export type PrintPrice =
  | {
      ok: true;
      /** Printing the pages of one copy. */
      printingPaisa: number;
      /** Binding and cover finish, per copy. */
      bindingPaisa: number;
      perCopyPaisa: number;
      discountPercent: number;
      discountPaisa: number;
      totalPaisa: number;
    }
  | { ok: false; field: 'pages' | 'paper'; message: string };

const rupees = (paisa: number) => Math.round(paisa / 100) * 100;

/** Pages print on both sides of a sheet: an odd count rounds up. Within the binding's limits. */
export function fitPages(rates: PrintRates, binding: Binding, pages: number): number {
  const [min, max] = rates.limits[binding];
  const even = Math.ceil(Math.max(0, Math.round(pages)) / 2) * 2;
  return Math.min(max, Math.max(min, even));
}

/** The price of a print job, or why it can't be made as chosen. */
export function printPrice(rates: PrintRates, spec: PrintSpec): PrintPrice {
  const [min, max] = rates.limits[spec.binding];
  if (spec.pages < min || spec.pages > max) {
    return { ok: false, field: 'pages', message: `A ${spec.binding} book has ${min} to ${max} pages` };
  }
  const page = rates.perPage[spec.interior][spec.paper];
  if (page == null) {
    return { ok: false, field: 'paper', message: 'That paper isn’t available with these inside pages' };
  }
  const pages = Math.ceil(spec.pages / 2) * 2;
  const printingPaisa = rupees((pages * page * rates.size[spec.size]) / 1000);
  const bindingPaisa = rates.binding[spec.binding] + rates.finish[spec.finish];
  const perCopyPaisa = printingPaisa + bindingPaisa;
  const discountPercent = [...rates.discounts].reverse().find((d) => spec.copies >= d.from)?.percent ?? 0;
  const gross = perCopyPaisa * spec.copies;
  const discountPaisa = rupees((gross * discountPercent) / 100);
  return {
    ok: true,
    printingPaisa,
    bindingPaisa,
    perCopyPaisa,
    discountPercent,
    discountPaisa,
    totalPaisa: gross - discountPaisa,
  };
}

const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => v || null);

/** POST /api/v1/print/jobs: the book, how to reach the customer, and where to send it. Files follow separately. */
export const printJobSchema = printSpecSchema.extend({
  requestId: z.uuid(),
  title: z.string().trim().min(1, 'Give the book a title, even a working one').max(200),
  customerName: z.string().trim().min(1, 'Enter your name').max(100),
  phone: z.string().transform((v, ctx) => {
    const phone = normalizePakistaniMobile(v);
    if (!phone) ctx.addIssue({ code: 'custom', message: 'Enter a mobile number, like 0300 1234567' });
    return phone ?? '';
  }),
  email: optional(200).refine(
    (v) => v == null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
    'Enter an email address, or leave it blank',
  ),
  city: z.string().trim().min(1, 'Enter your city').max(60),
  area: z.string().trim().min(1, 'Enter your area').max(100),
  line1: z.string().trim().min(1, 'Enter your house, street and block').max(200),
  note: optional(1000),
});
export type PrintJobInput = z.input<typeof printJobSchema>;
export type PrintJobRequest = z.output<typeof printJobSchema>;

export const PRINT_STATUSES = [
  'RECEIVED',
  'NEEDS_FIX',
  'AWAITING_PAYMENT',
  'PRINTING',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
] as const;
export type PrintStatus = (typeof PRINT_STATUSES)[number];

/** Where staff can move a job from each stage. Cancelling stops at printing: the paper is used by then. */
export const PRINT_MOVES: Record<PrintStatus, PrintStatus[]> = {
  RECEIVED: ['NEEDS_FIX', 'AWAITING_PAYMENT', 'CANCELLED'],
  NEEDS_FIX: ['RECEIVED', 'AWAITING_PAYMENT', 'CANCELLED'],
  AWAITING_PAYMENT: ['NEEDS_FIX', 'PRINTING', 'CANCELLED'],
  PRINTING: ['SHIPPED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

/** In the customer's words. */
export const PRINT_STATUS_LABELS: Record<PrintStatus, string> = {
  RECEIVED: 'Checking your files',
  NEEDS_FIX: 'A file needs fixing',
  AWAITING_PAYMENT: 'Ready to pay',
  PRINTING: 'Printing',
  SHIPPED: 'On its way',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};

/** `PJ-2041`. */
export const printJobLabel = (number: number) => `PJ-${number}`;

/** GET /api/v1/print: whether print on demand is open, and its rates while it is. */
export interface PrintOffer {
  open: boolean;
  rates: PrintRates | null;
}

/** GET /api/v1/print/jobs/:number?token=: a job as its customer sees it. */
export interface CustomerPrintJob {
  number: number;
  title: string;
  status: PrintStatus;
  spec: PrintSpec;
  quotedPaisa: number;
  finalPaisa: number | null;
  message: string | null;
  files: { interior: boolean; cover: boolean };
  createdAt: string;
  city: string;
}

/** The stages staff work a job through: the print-jobs board's columns (design: admin/print-jobs.html). */
export const PRINT_BOARD_STAGES = ['RECEIVED', 'NEEDS_FIX', 'AWAITING_PAYMENT', 'PRINTING', 'SHIPPED'] as const;
export type PrintBoardStage = (typeof PRINT_BOARD_STAGES)[number];
/** The most jobs a board column shows: far more than a print shop this size has in one stage. */
export const PRINT_BOARD_COLUMN_MAX = 50;

/** A job on the board, or in a list of finished ones. */
export interface StaffPrintJobCard extends CustomerPrintJob {
  id: string;
  customerName: string;
  phone: string;
  paidAt: string | null;
  /** Its last change: in most stages, when it got there. */
  updatedAt: string;
}

/** GET /api/v1/admin/print/board: each stage's jobs, oldest first, and how many jobs are in every stage. */
export interface PrintBoard {
  columns: Record<PrintBoardStage, StaffPrintJobCard[]>;
  counts: Record<PrintStatus, number>;
}

/** The admin's view of a job: everything, with links to its files. */
export interface AdminPrintJob extends CustomerPrintJob {
  id: string;
  customerName: string;
  phone: string;
  email: string | null;
  address: { city: string; area: string; line1: string };
  note: string | null;
  staffNote: string | null;
  paidAt: string | null;
  updatedAt: string;
  /** Short-lived links to the files (null when not sent, or storage isn't set up). */
  fileLinks: { interior: string | null; cover: string | null };
}

/** PATCH /api/v1/admin/print/jobs/:id */
export const printJobUpdateSchema = z.object({
  status: z.enum(PRINT_STATUSES),
  /** Rupees as paisa; required to ask for payment. */
  finalPaisa: paisa.nullish(),
  message: optional(1000),
  staffNote: optional(2000),
});
export type PrintJobUpdate = z.input<typeof printJobUpdateSchema>;
