import type { AccountPrintJob } from '@rp/shared/account';
import { printJobLabel } from '@rp/shared/print';
import type { Metadata } from 'next';
import { AccountTitle } from '@/components/store/account/account-section';
import Link from 'next/link';
import pages from '@/assets/art/print.webp';
import { AccountEmpty } from '@/components/store/account/account-empty';
import { StatusStamp } from '@/components/store/account/status-stamp';
import { buttonVariants } from '@/components/ui/button';
import { printJobAction, printJobBadge, printJobPrice } from '@/lib/account-print';
import { accountGet } from '@/lib/account-server';
import { getPrintOffer } from '@/lib/api';
import { PRINT_HREF, PRINT_JOBS_HREF, printJobHref } from '@/lib/routes';

export const metadata: Metadata = { title: 'Your print jobs', robots: { index: false, follow: false } };

const DAY = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Karachi',
});

/**
 * The books the customer sent us to print while signed in, newest first :
 * where each has got to, its price or quote, and the way to its own page.
 */
export default async function AccountPrintJobsPage() {
  const [{ jobs }, offer] = await Promise.all([
    accountGet<{ jobs: AccountPrintJob[] }>('/print-jobs', PRINT_JOBS_HREF),
    getPrintOffer(),
  ]);

  return (
    <>
      <AccountTitle>Your print jobs</AccountTitle>
      {jobs.length === 0 ? (
        <AccountEmpty
          drawing={pages}
          title="No print jobs yet"
          text="Books you send us to print while signed in show up here, with where each has got to."
        >
          {offer.open && (
            <Link href={PRINT_HREF} className={buttonVariants()}>
              Print a book
            </Link>
          )}
        </AccountEmpty>
      ) : (
        <ul className="flex flex-col">
          {jobs.map((job) => {
            const badge = printJobBadge(job.status);
            return (
              <li key={job.number}>
                <article
                  aria-labelledby={`job-${job.number}`}
                  className="grid items-start gap-x-8 gap-y-3 border-t border-line py-7 sm:grid-cols-[minmax(0,1fr)_auto]"
                >
                  <div className="min-w-0">
                    <h2
                      id={`job-${job.number}`}
                      className="font-serif text-[23px] leading-tight font-[650] tracking-tight break-words lg:text-[26px]"
                    >
                      {job.title}
                    </h2>
                    <p className="mt-1 text-ink-3">
                      Print job <span translate="no">{printJobLabel(job.number)}</span>, sent{' '}
                      {DAY.format(new Date(job.createdAt))}
                    </p>
                  </div>
                  <div>
                    <StatusStamp tone={badge.tone}>{badge.label}</StatusStamp>
                  </div>
                  <div className="min-w-0 sm:col-span-2">
                    <p className="text-ink-3">
                      {job.copies} {job.copies === 1 ? 'copy' : 'copies'},{' '}
                      <strong className="text-ink tabular-nums">{printJobPrice(job)}</strong>
                    </p>
                    <Link
                      href={printJobHref(job.number, job.token)}
                      className={buttonVariants({
                        variant: job.status === 'NEEDS_FIX' ? 'default' : 'outline',
                        size: 'sm',
                        className: 'mt-4 px-5',
                      })}
                    >
                      {printJobAction(job.status)}
                      <span className="sr-only">: {job.title}</span>
                    </Link>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
