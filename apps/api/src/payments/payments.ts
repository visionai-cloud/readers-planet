import type { PrismaClient } from '@rp/db';
import type { AdminBankAccount, BankAccountInput, PublicBankAccount } from '@rp/shared/payments';
import { countAttempt } from '../attempts';
import { imageKind } from '../catalog/covers';
import { ApiProblem } from '../errors';
import { contentHash, fileExtension, type ReceiptStore } from '../storage';

// Paying by bank transfer: the shop's accounts, the customer's receipt, and staff checking it.

export type ReceiptKind = 'jpeg' | 'png' | 'webp' | 'pdf';
/** One of RECEIPT_MEDIA_TYPES (@rp/shared/payments), the types the private bucket takes. */
const mediaType = (kind: ReceiptKind) => (kind === 'pdf' ? 'application/pdf' : `image/${kind}`);

/** A receipt's type from its first bytes: a photo (as covers read them) or a PDF; null for anything else. */
export function receiptKind(file: Buffer): ReceiptKind | null {
  return imageKind(file) ?? (file.toString('latin1', 0, 5) === '%PDF-' ? 'pdf' : null);
}

const publicAccount = (a: AdminBankAccount): PublicBankAccount => ({
  id: a.id,
  accountTitle: a.accountTitle,
  bankName: a.bankName,
  accountNumber: a.accountNumber,
  iban: a.iban,
});

type BankAccountRow = Awaited<ReturnType<PrismaClient['bankAccount']['create']>>;
const toAccount = (a: BankAccountRow): AdminBankAccount => ({
  id: a.id,
  accountTitle: a.accountTitle,
  bankName: a.bankName,
  accountNumber: a.accountNumber,
  iban: a.iban,
  isActive: a.isActive,
  sortOrder: a.sortOrder,
});

export async function bankAccounts(db: PrismaClient, { activeOnly = false } = {}): Promise<AdminBankAccount[]> {
  const rows = await db.bankAccount.findMany({
    where: activeOnly ? { isActive: true } : {},
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  });
  return rows.map(toAccount);
}

/** The accounts customers can pay into now. */
export const activeBankAccounts = async (db: PrismaClient) =>
  (await bankAccounts(db, { activeOnly: true })).map(publicAccount);

export const createBankAccount = async (db: PrismaClient, input: BankAccountInput) =>
  toAccount(await db.bankAccount.create({ data: input }));

export async function updateBankAccount(db: PrismaClient, id: string, input: BankAccountInput) {
  if (!(await db.bankAccount.count({ where: { id } })))
    throw new ApiProblem(404, 'NOT_FOUND', 'Bank account not found');
  return toAccount(await db.bankAccount.update({ where: { id }, data: input }));
}

export async function deleteBankAccount(db: PrismaClient, id: string) {
  const { count } = await db.bankAccount.deleteMany({ where: { id } });
  if (!count) throw new ApiProblem(404, 'NOT_FOUND', 'Bank account not found');
}

/** Receipts one order may send in an hour: each is stored and kept on record. */
const RECEIPTS_PER_ORDER_HOUR = 10;

/**
 * A customer's receipt for a bank-transfer order still waiting for its payment. Stored privately under a
 * content-named path, each one its own payment on record; one sent while the last waits takes its place (the older is
 * kept, no longer waiting). The order then waits for staff to check.
 */
export async function takeReceipt(
  db: PrismaClient,
  store: ReceiptStore,
  orderId: string,
  file: Buffer | null,
): Promise<void> {
  const kind = file && receiptKind(file);
  if (!file || !kind) {
    throw new ApiProblem(400, 'NOT_A_RECEIPT', 'This file isn’t a photo (JPEG, PNG or WebP) or a PDF.');
  }
  if ((await countAttempt(db, `receipt:order:${orderId}`, 60 * 60 * 1000)) > RECEIPTS_PER_ORDER_HOUR) {
    throw new ApiProblem(
      429,
      'TOO_MANY_ATTEMPTS',
      'Several receipts have been sent for this order in the last hour. Message us on WhatsApp and we’ll help.',
    );
  }
  const order = await db.order.findUniqueOrThrow({
    where: { id: orderId },
    select: { number: true, paymentMethod: true, paymentStatus: true, status: true, totalPaisa: true },
  });
  if (order.paymentMethod !== 'BANK_TRANSFER') {
    throw new ApiProblem(409, 'ORDER_CHANGED', 'This order is paid on delivery: no receipt is needed.');
  }
  if (order.status !== 'PENDING_CONFIRMATION' || !['UNPAID', 'AWAITING_VERIFICATION'].includes(order.paymentStatus)) {
    throw new ApiProblem(409, 'ORDER_CHANGED', 'This order’s payment is already received, or the order is closed.');
  }
  const receiptPath = `orders/${order.number}/${contentHash(file)}.${fileExtension(kind)}`;
  await store.put(receiptPath, file, mediaType(kind));
  await db.$transaction(async (tx) => {
    // Only while the payment still waits: staff may have just marked it received.
    const moved = await tx.order.updateMany({
      where: {
        id: orderId,
        status: 'PENDING_CONFIRMATION',
        paymentStatus: { in: ['UNPAID', 'AWAITING_VERIFICATION'] },
      },
      data: { paymentStatus: 'AWAITING_VERIFICATION' },
    });
    if (!moved.count) {
      throw new ApiProblem(409, 'ORDER_CHANGED', 'This order’s payment is already received, or the order is closed.');
    }
    // The receipt waiting before stays on record, no longer waiting: staff act on the one they opened.
    await tx.payment.updateMany({ where: { orderId, status: 'PENDING' }, data: { status: 'FAILED' } });
    await tx.payment.create({ data: { orderId, method: 'BANK_TRANSFER', amountPaisa: order.totalPaisa, receiptPath } });
    await tx.orderEvent.create({ data: { orderId, type: 'receipt_sent', message: 'Bank transfer receipt sent' } });
  });
}

/** A short-lived link to a payment's receipt, for staff. */
export async function receiptLink(db: PrismaClient, store: ReceiptStore, paymentId: string): Promise<string> {
  const payment = await db.payment.findUnique({ where: { id: paymentId }, select: { receiptPath: true } });
  if (!payment?.receiptPath) throw new ApiProblem(404, 'NOT_FOUND', 'Receipt not found');
  return store.signedUrl(payment.receiptPath, 300);
}
