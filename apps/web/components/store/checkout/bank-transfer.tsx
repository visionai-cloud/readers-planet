'use client';

import { formatPKR } from '@rp/shared';
import { orderLabel } from '@rp/shared/checkout';
import { formatIban, receiptProblem, type PublicBankAccount } from '@rp/shared/payments';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { uploadReceipt } from '@/lib/checkout-client';
import { payByLabel } from '@/lib/tracking';
import { cn } from '@/lib/utils';

/**
 * Paying a bank-transfer order: the amount, the reference, the shop's accounts, and sending the receipt (a photo or a
 * PDF), which the page then shows as being checked.
 */
export function BankTransfer({
  number,
  token,
  totalPaisa,
  accounts,
  receiptSentAt,
  lastRejection,
  payBy,
}: {
  number: number;
  token: string;
  totalPaisa: number;
  accounts: PublicBankAccount[];
  receiptSentAt: string | null;
  lastRejection: string | null;
  /** The time to pay by while unpaid; the order is cancelled after it. */
  payBy: string | null;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async (file: File) => {
    if (input.current) input.current.value = '';
    const problem = receiptProblem(file);
    if (problem) return setError(problem);
    setPending(true);
    setError(null);
    const res = await uploadReceipt(number, token, file);
    setPending(false);
    if (!res.ok) return setError(res.message);
    router.refresh();
  };

  return (
    <section
      aria-labelledby="pay"
      className="flex flex-col gap-4 rounded-xl border-[1.5px] border-marigold bg-marigold-soft p-5"
    >
      <h2 id="pay" className="font-serif text-xl font-bold">
        Pay by bank transfer
      </h2>
      {lastRejection && (
        <p role="alert" className="rounded-[10px] bg-surface px-3.5 py-3 text-sm">
          <strong className="text-bad">We couldn’t match your last receipt:</strong> {lastRejection} Send another one
          below.
        </p>
      )}
      <p>
        Transfer <strong className="tabular-nums">{formatPKR(totalPaisa)}</strong> and write{' '}
        <strong translate="no">{orderLabel(number)}</strong> as the reference, so we can find it.
      </p>
      {payBy && (
        <p>
          Send the receipt by <strong>{payByLabel(payBy)}</strong>. After that the order is cancelled and the books go
          back on sale.
        </p>
      )}
      {accounts.length === 0 && (
        <p className="rounded-[10px] bg-surface px-3.5 py-3 text-sm">
          Our bank details are being updated. Message us on WhatsApp with your order number for them, then send the
          receipt here.
        </p>
      )}
      <ul className="flex flex-col gap-3 empty:hidden" aria-label="Our bank accounts">
        {accounts.map((a) => (
          <li key={a.id} className="rounded-[10px] bg-surface p-4">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-ink-3">Bank</dt>
              <dd className="font-semibold">{a.bankName}</dd>
              <dt className="text-ink-3">Account title</dt>
              <dd className="font-semibold">{a.accountTitle}</dd>
              <dt className="text-ink-3">Account number</dt>
              <dd className="font-semibold tabular-nums select-all">{a.accountNumber}</dd>
              {a.iban && (
                <>
                  <dt className="text-ink-3">IBAN</dt>
                  <dd className="font-semibold break-all tabular-nums select-all">{formatIban(a.iban)}</dd>
                </>
              )}
            </dl>
          </li>
        ))}
      </ul>
      {receiptSentAt ? (
        <p role="status" className="font-semibold">
          Receipt sent. We’re checking it, and we’ll confirm your order once the payment shows in our account.
        </p>
      ) : (
        <p className="text-sm text-ink-2">Then send us the receipt: a screenshot or a PDF from your banking app.</p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <label
          className={cn(
            buttonVariants({ variant: receiptSentAt ? 'outline' : 'default' }),
            'cursor-pointer has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus has-[:disabled]:pointer-events-none has-[:disabled]:opacity-50',
          )}
        >
          {pending ? 'Sending…' : receiptSentAt ? 'Send a different receipt' : 'Send the receipt'}
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            className="sr-only"
            disabled={pending}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void send(file);
            }}
          />
        </label>
      </div>
      <p role="alert" className="text-sm font-semibold text-bad empty:hidden">
        {error}
      </p>
    </section>
  );
}
