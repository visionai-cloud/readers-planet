import { formatPKR } from '@rp/shared';
import { BINDINGS, FINISHES, INTERIORS, PAPERS, PRINT_SIZES, printJobLabel, type PrintStatus } from '@rp/shared/print';
import { CheckIcon } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { StatusStamp } from '@/components/store/account/status-stamp';
import { Slip, SlipRow, SlipTitle } from '@/components/store/checkout/slip';
import { JobFiles } from '@/components/store/print/job-files';
import { PrintedBook } from '@/components/store/print/printed-book';
import { WhatsAppGlyph } from '@/components/store/whatsapp-glyph';
import { printJobBadge } from '@/lib/account-print';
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
const HEADING = 'font-serif text-[25px] leading-tight font-[650] tracking-[-0.018em] lg:text-[28px]';
const label = (list: readonly { value: string; label: string }[], v: string) =>
  list.find((o) => o.value === v)?.label ?? v;

/** A print job as its customer sees it, through the private link sent when they made it: the book, its price, its progress. */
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
  const details: [string, string][] = [
    ['Pages', String(s.pages)],
    ['Size', label(PRINT_SIZES, s.size)],
    ['Binding', label(BINDINGS, s.binding)],
    ['Inside', label(INTERIORS, s.interior)],
    ['Paper', label(PAPERS, s.paper)],
    ['Cover', label(FINISHES, s.finish)],
    ['Copies', s.copies.toLocaleString('en')],
  ];
  const canSend = job.status === 'RECEIVED' || job.status === 'NEEDS_FIX';
  // Sent with the job from the print page, a file that didn't arrive (print-request-form.tsx).
  const failed = (await searchParams).failed;
  const missed = failed === 'interior' ? 'inside pages' : failed === 'cover' ? 'cover' : null;

  const badge = printJobBadge(job.status);
  const toDo = job.status === 'AWAITING_PAYMENT' || job.status === 'NEEDS_FIX' || (canSend && !job.files.interior);
  const toPay = job.status === 'AWAITING_PAYMENT' && payments && payments.bankAccounts.length > 0;

  return (
    <div className="mx-auto grid max-w-[1180px] gap-x-16 gap-y-10 px-4 pt-6 pb-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)] lg:grid-rows-[auto_1fr] lg:gap-y-0 lg:px-8 lg:pt-9 lg:pb-20 xl:gap-x-24">
      <div className="min-w-0">
        <StatusStamp tone={badge.tone}>{badge.label}</StatusStamp>
        <h1 className="mt-4 font-serif text-[34px] leading-[1.05] font-[650] tracking-[-0.022em] text-balance break-words lg:text-[50px]">
          {job.title}
        </h1>
        <p className="mt-2 text-[17px] text-ink-3">
          Print job <span translate="no">{printJobLabel(job.number)}</span>
        </p>

        {missed && canSend && !job.files[failed as 'interior' | 'cover'] && (
          <p role="alert" className="mt-6 rounded-2xl bg-bad-soft px-5 py-4">
            Your job is saved, but your {missed} didn’t upload. Send the file again below, or on WhatsApp.
          </p>
        )}

        {job.message && (
          <p
            role={job.status === 'NEEDS_FIX' ? 'alert' : undefined}
            className={cn(
              'mt-6 rounded-2xl px-5 py-4 text-[17px] whitespace-pre-line',
              job.status === 'NEEDS_FIX' ? 'bg-bad-soft' : 'bg-soft',
            )}
          >
            {job.message}
          </p>
        )}
      </div>

      {/* Phones: after the price, unless there is something for the customer to do. */}
      <div className={cn('min-w-0', !toDo && 'max-lg:order-1')}>
        {job.status !== 'CANCELLED' && (
          <ol aria-label="Progress" className="lg:mt-8">
            {STEPS.map((step, i) => {
              const done = i < at || delivered;
              const now = i === at && !delivered;
              return (
                <li
                  key={step.status}
                  aria-current={now ? 'step' : undefined}
                  className="relative flex items-center gap-4 pb-5 text-[17px] not-last:before:absolute not-last:before:top-9 not-last:before:bottom-0 not-last:before:left-[17px] not-last:before:border-l-2 not-last:before:border-dotted not-last:before:border-line-strong last:pb-0"
                >
                  <span
                    aria-hidden
                    className={cn(
                      'grid size-9 shrink-0 place-items-center rounded-full font-serif text-[17px] font-[650]',
                      done ? 'bg-ok text-surface' : now ? 'bg-brand text-surface' : 'bg-rose text-brand-strong',
                    )}
                  >
                    {done ? <CheckIcon className="size-5" strokeWidth={3} /> : i + 1}
                  </span>
                  <span className={done || now ? 'font-bold' : 'text-ink-3'}>
                    {step.label}
                    <span className="sr-only">{done ? ', done' : now ? ', now' : ''}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        )}

        {toPay && (
          <section aria-labelledby="pay" className="mt-10">
            <h2 id="pay" className={HEADING}>
              How to pay
            </h2>
            <p className="mt-2 text-[17px]">
              Pay {formatPKR(job.finalPaisa ?? job.quotedPaisa)} by bank transfer, with {printJobLabel(job.number)} as
              the reference, then send us the receipt on WhatsApp. We print once it arrives.
            </p>
            <ul className="mt-4 grid gap-3">
              {payments.bankAccounts.map((a) => (
                <li key={a.id} className="rounded-3xl bg-soft px-6 py-5">
                  <p className="font-serif text-xl font-[650]">{a.bankName}</p>
                  <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-1.5 [&>dt]:text-ink-3">
                    <dt>Name</dt>
                    <dd>{a.accountTitle}</dd>
                    <dt>Account</dt>
                    <dd translate="no" className="font-semibold break-all tabular-nums">
                      {a.accountNumber}
                    </dd>
                    {a.iban && (
                      <>
                        <dt>IBAN</dt>
                        <dd translate="no" className="font-semibold break-all tabular-nums">
                          {a.iban}
                        </dd>
                      </>
                    )}
                  </dl>
                </li>
              ))}
            </ul>
          </section>
        )}

        {canSend && (
          <section aria-labelledby="files" className="mt-10">
            <h2 id="files" className={HEADING}>
              Your files
            </h2>
            <p className="mt-2 mb-5 text-[17px] text-ink-3">
              Inside pages: {job.files.interior ? 'received' : 'not sent yet'} · Cover:{' '}
              {job.files.cover ? 'received' : 'not sent yet'}
            </p>
            <JobFiles number={job.number} token={token} has={job.files} />
          </section>
        )}

        <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3">
          {whatsapp && (
            <a
              href={whatsappHref(
                whatsapp,
                whatsappText(`I have a question about print job ${printJobLabel(job.number)}`),
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-whatsapp px-6 font-bold text-surface hover:brightness-110"
            >
              <WhatsAppGlyph className="size-5" />
              Ask about this job on WhatsApp
            </a>
          )}
          <p className="text-[15px] text-ink-3">Keep this page’s link: it’s how you come back to your job.</p>
        </div>
      </div>

      <div className="lg:sticky lg:top-[92px] lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
        <PrintedBook spec={s} title={job.title} className="mx-auto w-[46%] lg:w-[58%]" />
        <div aria-hidden className="board mt-[-5px]" />
        <Slip main className="mt-6">
          <SlipTitle>Price</SlipTitle>
          {job.finalPaisa != null ? (
            <p className="mt-1 text-[28px] leading-tight font-extrabold tabular-nums">{formatPKR(job.finalPaisa)}</p>
          ) : (
            <p className="mt-1">
              <span className="text-[28px] leading-tight font-extrabold tabular-nums">
                {formatPKR(job.quotedPaisa)}
              </span>{' '}
              <span className="block text-[15px] text-ink-3">
                from the calculator; we confirm it once your files are checked.
              </span>
            </p>
          )}
          <dl className="mt-3 border-t border-rose pt-2">
            {details.map(([name, value]) => (
              <SlipRow key={name} label={<span className="text-ink-3">{name}</span>}>
                {value}
              </SlipRow>
            ))}
          </dl>
        </Slip>
      </div>
    </div>
  );
}
