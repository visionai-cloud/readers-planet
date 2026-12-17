import { formatPKR } from '@rp/shared';
import {
  BINDINGS,
  FINISHES,
  INTERIORS,
  PAPERS,
  PRINT_SIZES,
  PRINT_STATUS_LABELS,
  printJobLabel,
  type PrintStatus,
} from '@rp/shared/print';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { JobFiles } from '@/components/store/print/job-files';
import { getPaymentMethods, getPrintJob } from '@/lib/api';
import type { SearchParams } from '@/lib/listing';
import { storeConfig, whatsappHref, whatsappText } from '@/lib/store';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Your print job', robots: { index: false, follow: false } };

type Props = { params: Promise<{ number: string }>; searchParams: Promise<SearchParams> };

const STEPS: { status: PrintStatus; label: string }[] = [
  { status: 'RECEIVED', label: 'Files checked' },
  { status: 'AWAITING_PAYMENT', label: 'Proof and payment' },
  { status: 'PRINTING', label: 'Printing' },
  { status: 'SHIPPED', label: 'On its way' },
  { status: 'DELIVERED', label: 'Delivered' },
];
const label = (list: readonly { value: string; label: string }[], v: string) =>
  list.find((o) => o.value === v)?.label ?? v;

/** A print job as its customer sees it, through the private link sent when they made it. */
export default async function PrintJobPage({ params, searchParams }: Props) {
  const number = Number((await params).number);
  const token = (await searchParams).t;
  if (!Number.isInteger(number) || number < 1 || typeof token !== 'string' || token.length < 16) notFound();
  const job = await getPrintJob(number, token);
  if (!job) notFound();
  const payments = job.status === 'AWAITING_PAYMENT' ? await getPaymentMethods() : null;
  const { whatsapp } = storeConfig();
  // The step the job is on: a file to fix is still the first.
  const at = STEPS.findIndex((step) => step.status === (job.status === 'NEEDS_FIX' ? 'RECEIVED' : job.status));
  const delivered = job.status === 'DELIVERED';
  const s = job.spec;
  const summary = [
    `${s.pages} pages`,
    label(PRINT_SIZES, s.size),
    label(BINDINGS, s.binding).toLowerCase(),
    label(INTERIORS, s.interior).toLowerCase(),
    label(PAPERS, s.paper),
    label(FINISHES, s.finish).toLowerCase(),
    s.copies === 1 ? '1 copy' : `${s.copies} copies`,
  ].join(' · ');
  const canSend = job.status === 'RECEIVED' || job.status === 'NEEDS_FIX';
  // Sent with the job from the print page, a file that didn't arrive (print-request-form.tsx).
  const failed = (await searchParams).failed;
  const missed = failed === 'interior' ? 'inside pages' : failed === 'cover' ? 'cover' : null;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5 px-4 py-8 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-serif text-[28px] font-bold break-words text-balance">
            <span translate="no">{printJobLabel(job.number)}</span> · {job.title}
          </h1>
          <p className="text-sm text-ink-3">{summary}</p>
        </div>
        <span
          className={cn(
            'inline-flex h-7 items-center rounded-md px-2.5 text-sm font-bold',
            job.status === 'NEEDS_FIX' || job.status === 'CANCELLED'
              ? 'bg-bad-soft text-bad'
              : 'bg-ok-soft text-ok-ink',
          )}
        >
          {PRINT_STATUS_LABELS[job.status]}
        </span>
      </div>

      {missed && canSend && !job.files[failed as 'interior' | 'cover'] && (
        <p role="alert" className="rounded-xl bg-bad-soft px-4 py-3">
          Your job is saved, but your {missed} didn’t upload. Send the file again below, or on WhatsApp.
        </p>
      )}

      {job.message && (
        <p
          role={job.status === 'NEEDS_FIX' ? 'alert' : undefined}
          className={cn('rounded-xl px-4 py-3', job.status === 'NEEDS_FIX' ? 'bg-bad-soft' : 'bg-soft')}
        >
          {job.message}
        </p>
      )}

      {job.status !== 'CANCELLED' && (
        <ol aria-label="Progress" className="grid grid-cols-5 gap-1.5">
          {STEPS.map((step, i) => {
            const done = i < at || delivered;
            const now = i === at && !delivered;
            return (
              <li key={step.status} aria-current={now ? 'step' : undefined} className="flex flex-col gap-1.5">
                <span className={cn('h-1.5 rounded-full', done ? 'bg-ok' : now ? 'bg-marigold' : 'bg-line')} />
                <span className={cn('text-xs', done || now ? 'font-bold' : 'text-ink-3')}>
                  {i + 1}. {step.label}
                  <span className="sr-only">{done ? ', done' : now ? ', now' : ''}</span>
                </span>
              </li>
            );
          })}
        </ol>
      )}

      <section className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-5">
        <h2 className="font-sans text-base font-bold">Price</h2>
        {job.finalPaisa != null ? (
          <p className="text-2xl font-extrabold tabular-nums">{formatPKR(job.finalPaisa)}</p>
        ) : (
          <p>
            <span className="text-2xl font-extrabold tabular-nums">{formatPKR(job.quotedPaisa)}</span>{' '}
            <span className="text-sm text-ink-3">from the calculator; we confirm it once your files are checked.</span>
          </p>
        )}
        {job.status === 'AWAITING_PAYMENT' && payments && payments.bankAccounts.length > 0 && (
          <div className="flex flex-col gap-2 pt-2">
            <p className="font-semibold">
              Pay {formatPKR(job.finalPaisa ?? job.quotedPaisa)} by bank transfer, with {printJobLabel(job.number)} as
              the reference, then send us the receipt on WhatsApp. We print once it arrives.
            </p>
            <ul className="flex flex-col gap-2">
              {payments.bankAccounts.map((a) => (
                <li key={a.id} className="rounded-lg bg-soft px-3.5 py-2.5 text-sm">
                  <strong>{a.bankName}</strong> · {a.accountTitle}
                  <br />
                  Account{' '}
                  <span translate="no" className="break-all tabular-nums">
                    {a.accountNumber}
                  </span>
                  {a.iban && (
                    <>
                      {' '}
                      · IBAN{' '}
                      <span translate="no" className="break-all tabular-nums">
                        {a.iban}
                      </span>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {canSend && (
        <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5">
          <h2 className="font-sans text-base font-bold">Your files</h2>
          <p className="text-sm text-ink-2">
            Inside pages: {job.files.interior ? 'received' : 'not sent yet'} · Cover:{' '}
            {job.files.cover ? 'received' : 'not sent yet'}
          </p>
          <JobFiles number={job.number} token={token} has={job.files} />
        </section>
      )}

      {whatsapp && (
        <a
          href={whatsappHref(whatsapp, whatsappText(`I have a question about print job ${printJobLabel(job.number)}`))}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-12 items-center justify-center rounded-[10px] bg-whatsapp px-5 font-bold text-surface"
        >
          Ask about this job on WhatsApp
        </a>
      )}
      <p className="text-[13px] text-ink-3">Keep this page’s link: it’s how you come back to your job.</p>
    </div>
  );
}
