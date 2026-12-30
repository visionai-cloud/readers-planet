// Customer accounts: sign-up rules, the profile, saved addresses and the wishlist. Shared by the API and the store's
// account pages. Imports zod: server and account pages only.
import { z } from 'zod';
import type { FulfilmentStatus, OrderStatus } from './admin-orders';
import type { WorkCard } from './catalog';
import type { PaymentMethod, PaymentStatus } from './checkout';
import { normalizePakistaniMobile } from './phone';
import type { PrintStatus } from './print';

/** Customers' passwords (staff need 12 characters and an authenticator app). */
export const CUSTOMER_PASSWORD_MIN = 8;
export const CUSTOMER_PASSWORD_MAX = 128;
/** Saved addresses per customer. */
export const MAX_ADDRESSES = 10;
/** Books on one wishlist. */
export const MAX_WISHLIST = 200;
/** Books a guest can keep on the wishlist in their browser (a cookie, so it stays small) until they sign in. */
export const GUEST_WISHLIST_MAX = 50;

/** POST /api/v1/account/orders/claim: a guest order, taken into the account with its own link (number and secret). */
export const orderClaimSchema = z
  .object({
    number: z.number().int().min(1).max(2_147_483_647),
    token: z.string().min(1).max(100),
    /** The mobile number on the order, unless the account's email is the one given at checkout. */
    phone: z.string().trim().min(1).max(20).optional(),
  })
  .strict();
export type OrderClaim = z.infer<typeof orderClaimSchema>;

/** POST /api/v1/account/wishlist/merge: a guest's saved books, taken into the account on sign-in. */
export const wishlistMergeSchema = z
  .object({ slugs: z.array(z.string().min(1).max(200)).max(GUEST_WISHLIST_MAX) })
  .strict();
export const ADDRESS_LABELS = ['Home', 'Office', 'Other'] as const;
export type AddressLabel = (typeof ADDRESS_LABELS)[number];

const required = (max: number, message: string) => z.string().trim().min(1, message).max(max);
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => v || null);
const mobile = z.string().transform((v, ctx) => {
  const phone = normalizePakistaniMobile(v);
  if (!phone) ctx.addIssue({ code: 'custom', message: 'Enter a mobile number, like 0300 1234567' });
  return phone ?? '';
});

/** The Create account form, checked in the browser before it goes to sign-up. */
export const signUpSchema = z.object({
  name: required(100, 'Enter your name'),
  email: z
    .string()
    .trim()
    .max(200)
    .pipe(z.email({ message: 'Enter an email address, like name@example.com' })),
  password: z
    .string()
    .min(CUSTOMER_PASSWORD_MIN, `Use at least ${CUSTOMER_PASSWORD_MIN} characters`)
    .max(CUSTOMER_PASSWORD_MAX, `Use at most ${CUSTOMER_PASSWORD_MAX} characters`),
});

/** PATCH /api/v1/account: the name, and a mobile number for delivery (empty to remove it). */
export const profilePatchSchema = z
  .object({
    name: required(100, 'Enter your name'),
    phone: z
      .string()
      .nullable()
      .transform((v, ctx) => {
        if (!v?.trim()) return null;
        const phone = normalizePakistaniMobile(v);
        if (!phone) ctx.addIssue({ code: 'custom', message: 'Enter a mobile number, like 0300 1234567' });
        return phone;
      }),
  })
  .strict();

/** POST and PUT /api/v1/account/addresses[/:id]. */
export const addressInputSchema = z
  .object({
    label: z.enum(ADDRESS_LABELS).nullable(),
    recipientName: required(100, 'Enter the name to deliver to'),
    phone: mobile,
    city: required(60, 'Choose the city'),
    area: required(100, 'Enter the area or town'),
    line1: required(200, 'Enter the house, street and block'),
    landmark: optional(200),
    isDefault: z.boolean(),
  })
  .strict();

export type SignUpInput = z.infer<typeof signUpSchema>;
export type ProfilePatch = z.infer<typeof profilePatchSchema>;
export type AddressInput = z.infer<typeof addressInputSchema>;

/** GET /api/v1/account: who is signed in. The header shows the first name and the wishlist count. */
export interface AccountProfile {
  name: string;
  email: string;
  /** E.164, or null when not given yet. */
  phone: string | null;
  wishlistCount: number;
}

export interface AccountAddress extends Omit<AddressInput, 'label'> {
  id: string;
  label: AddressLabel | null;
}

/** One row of GET /api/v1/account/orders, newest first. `token` opens the order's own page (receipt upload). */
export interface AccountOrderSummary {
  number: number;
  token: string;
  placedAt: string;
  status: OrderStatus;
  fulfilmentStatus: FulfilmentStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  totalPaisa: number;
  /**
   * `editionId` is null for an edition since deleted (it can't be bought again); `workSlug` is its book's address, for
   * "Write a review" once the order has reached them.
   */
  items: {
    title: string;
    /** For its cover, when it has an Urdu one. */
    titleUr: string | null;
    quantity: number;
    editionId: string | null;
    coverPath: string | null;
    workSlug: string | null;
  }[];
}

/**
 * One row of GET /api/v1/account/print-jobs, newest first: a print job the customer sent while signed in. `token`
 * opens the job's own page.
 */
export interface AccountPrintJob {
  number: number;
  token: string;
  title: string;
  status: PrintStatus;
  copies: number;
  /** Staff's price once the files are checked (`priceFinal`), the calculator's quote until then. */
  pricePaisa: number;
  priceFinal: boolean;
  createdAt: string;
}

/** GET /api/v1/account/wishlist: the books still in the store, newest first. */
export interface Wishlist {
  items: WorkCard[];
}

/** GET /api/v1/account/wishlist/ids: which books are on it, for the hearts on cards. */
export interface WishlistIds {
  slugs: string[];
}
