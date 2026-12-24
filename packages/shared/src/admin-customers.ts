// Staff's customers list (design: admin/customers.html). A customer is a phone number that has ordered: guests and
// account holders alike, as the COD queue's history counts them. Server side and admin pages only (it imports zod).
import { z } from 'zod';
import { normalizePakistaniMobile } from './phone';

export const CUSTOMER_SORTS = ['recent', 'orders', 'spent'] as const;
export type CustomerSort = (typeof CUSTOMER_SORTS)[number];

/** GET /api/v1/admin/customers */
export const adminCustomersQuerySchema = z.object({
  /** An order number (that order's customer), a phone number or its last digits, or part of a name. */
  q: z.string().trim().min(1).max(100).optional(),
  /** The city of their latest order, any case. */
  city: z.string().trim().min(1).max(60).optional(),
  /** Only customers who refused a parcel (it came back from the courier). */
  refused: z.literal('1').optional(),
  /** With an account, or guests only. */
  account: z.enum(['yes', 'no']).optional(),
  /** Latest order first, most orders, or most spent. */
  sort: z.enum(CUSTOMER_SORTS).default('recent'),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});
export type AdminCustomersQuery = z.infer<typeof adminCustomersQuerySchema>;

export interface AdminCustomer {
  /** E.164: the customer's key. */
  phone: string;
  /** As on their latest order. */
  name: string;
  city: string;
  /** The latest email they gave, if any. */
  email: string | null;
  /** Any of their orders placed signed in to a customer account. */
  account: boolean;
  orders: number;
  delivered: number;
  /** Parcels that came back from the courier. */
  refused: number;
  cancelled: number;
  /** The totals of their delivered orders. */
  spentPaisa: number;
  prepay: CustomerPrepay;
  /** Staff's notes on the number, if any. */
  note: CustomerNoteView | null;
  firstOrderAt: string;
  lastOrderAt: string;
}

export interface AdminCustomerList {
  items: AdminCustomer[];
  /** Customers matching the search and filters. */
  total: number;
  page: number;
  pageCount: number;
  /** Over every customer, whatever the filters. */
  summary: {
    customers: number;
    withAccount: number;
    refused: number;
    /** Customers who must pay first: two parcels or more came back (`mustPayFirst`). */
    prepayOnly: number;
  };
}

/**
 * Whether a customer must pay first (no cash on delivery at checkout), and staff's choice while it holds: put on
 * prepay, or lifted (until another parcel comes back), by whom and when. `staff` is null when the 2-refusal rule decides.
 */
export interface CustomerPrepay {
  on: boolean;
  staff: { choice: 'on' | 'lifted'; by: string | null; at: string } | null;
}

/** A customer's number in any form, kept as E.164 (the key staff see customers by). */
const phoneField = z.string().transform((v, ctx) => {
  const phone = normalizePakistaniMobile(v);
  if (!phone) ctx.addIssue({ code: 'custom', message: 'Enter a mobile number, like 0300 1234567' });
  return phone ?? '';
});

/**
 * PUT /api/v1/admin/customers/prepay: staff put a number on prepay, or lift it. `refused`: the refused parcels the
 * panel showed; the choice is refused if another came back since (a lift covers the refusals staff saw).
 */
export const prepaySchema = z
  .object({
    phone: phoneField,
    prepayOnly: z.boolean(),
    refused: z.number().int().min(0).max(1_000_000),
  })
  .strict();
export type PrepayInput = z.infer<typeof prepaySchema>;

export const MAX_CUSTOMER_NOTE = 1000;

/** Staff's notes on a customer's number (design: customers.html's Notes): the text, who last changed it, and when. */
export interface CustomerNoteView {
  text: string;
  by: string | null;
  at: string;
}

/** PUT /api/v1/admin/customers/note: staff's notes on a number; blank clears them. */
export const customerNoteSchema = z
  .object({
    phone: phoneField,
    note: z
      .string()
      .trim()
      .max(MAX_CUSTOMER_NOTE, 'Keep notes under 1,000 characters')
      .transform((v) => v || null),
  })
  .strict();
export type CustomerNoteInput = z.infer<typeof customerNoteSchema>;
