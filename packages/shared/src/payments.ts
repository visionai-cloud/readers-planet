// Paying by bank transfer: the shop's bank accounts (set by staff) and the customer's receipt. Server and admin or
// checkout pages (it imports zod).
import { z } from 'zod';

/** A receipt: a photo or PDF, up to 5 MB (the private bucket's own limits). */
export const RECEIPT_MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const;
export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;
export const RECEIPT_TOO_LARGE = 'The receipt can be up to 5 MB. Take a screenshot of it instead.';

/** Why a chosen receipt can't be uploaded, or null. A file of unknown type goes up: the API reads its type. */
export function receiptProblem(file: { type: string; size: number }): string | null {
  if (file.type && !(RECEIPT_MEDIA_TYPES as readonly string[]).includes(file.type)) {
    return 'Choose a photo (JPEG, PNG or WebP) or a PDF of the receipt. On an iPhone, take a screenshot of it.';
  }
  if (file.size > MAX_RECEIPT_BYTES) return RECEIPT_TOO_LARGE;
  return null;
}

/** POST and PATCH /api/v1/admin/bank-accounts. */
export const bankAccountInputSchema = z
  .object({
    accountTitle: z.string().trim().min(1, 'Enter the account title').max(100),
    bankName: z.string().trim().min(1, 'Enter the bank').max(100),
    accountNumber: z
      .string()
      .trim()
      .regex(/^\d[\d -]{3,32}\d$/, 'Enter the account number: digits, with spaces or dashes if you like'),
    /** Stored without spaces, upper case. Blank: none. */
    iban: z
      .string()
      .nullable()
      .optional()
      .transform((v, ctx) => {
        const iban = (v ?? '').replace(/\s/g, '').toUpperCase();
        if (!iban) return null;
        if (!/^PK\d{2}[A-Z]{4}\d{16}$/.test(iban)) {
          ctx.addIssue({
            code: 'custom',
            message: 'Enter a Pakistani IBAN: PK, 2 digits, 4 letters for the bank, 16 digits',
          });
        }
        return iban;
      }),
    isActive: z.boolean(),
    sortOrder: z.number().int().min(0).max(1000).default(0),
  })
  .strict();
export type BankAccountInput = z.infer<typeof bankAccountInputSchema>;

/** A bank account as customers see it (GET /api/v1/payment-methods, the order page). */
export interface PublicBankAccount {
  id: string;
  accountTitle: string;
  bankName: string;
  accountNumber: string;
  iban: string | null;
}

/** GET /api/v1/admin/bank-accounts */
export interface AdminBankAccount extends PublicBankAccount {
  isActive: boolean;
  sortOrder: number;
}

/** GET /api/v1/payment-methods: how customers can pay. Bank transfer is offered while an account is active. */
export interface PaymentMethods {
  bankAccounts: PublicBankAccount[];
}

/** How long a customer has to pay by bank transfer before the order is cancelled and its books go back on sale. */
export const PAY_WITHIN_HOURS = 48;

/** The deadline to pay, counted from `from`: the order, or a rejected receipt (which gives the full time again). */
export const payDeadline = (from: Date): Date => new Date(from.getTime() + PAY_WITHIN_HOURS * 60 * 60 * 1000);

/** `PK36 SCBL 0000 0011 2345 6702`: an IBAN in groups of four, as banks print it. */
export const formatIban = (iban: string) => iban.replace(/(.{4})(?=.)/g, '$1 ');
