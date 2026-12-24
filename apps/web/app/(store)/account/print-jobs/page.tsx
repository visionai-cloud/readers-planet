import type { AccountPrintJob } from '@rp/shared/account';
import { printJobLabel } from '@rp/shared/print';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge } from '@/components/admin/badge';
import { buttonVariants } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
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
 * The books the customer sent us to print while signed in, newest first (design: AccountOrders.dc.html's Print jobs):
 * where each has got to, its price or quote, and the way to its own page.
 */
export default async function AccountPrintJobsPage() {
  const [{ jobs }, offer] = await Promise.all([
    accountGet<{ jobs: AccountPrintJob[] }>('/print-jobs', PRINT_JOBS_HREF),
    getPrintOffer(),
  ]);

  return (
    <>
      <h1 className="font-serif text-[30px] leading-[1.15] font-bold tracking-[-0.02em] lg:text-[40px]">
        Your print jobs
      </h1>
      {jobs.length === 0 ? (
        <Empty className="border border-line bg-surface py-12">
          <EmptyHeader>
            <EmptyTitle className="text-lg font-bold">No print jobs yet</EmptyTitle>
            <EmptyDescription>
              Books you send us to print while signed in show up here, with where each has got to.
            </EmptyDescription>
          </EmptyHeader>
          {offer.open && (
            <EmptyContent>
              <Link href={PRINT_HREF} className={buttonVariants()}>
                Print a book
              </Link>
            </EmptyContent>
          )}
        </Empty>
      ) : (
        <ul className="flex flex-col gap-5">
          {jobs.map((job) => {
            const badge = printJobBadge(job.status);
            return (
              <li key={job.number}>
                <article
                  aria-labelledby={`job-${job.number}`}
                  className="overflow-hidden rounded-[14px] border border-line bg-surface"
                >
                  <header className="flex flex-wrap items-center gap-x-7 gap-y-1.5 border-b border-line bg-paper px-5 py-3.5 text-sm text-ink-2">
                    <span>
                      Print job <strong className="font-bold text-ink">{printJobLabel(job.number)}</strong>
                    </span>
                    <span>
                      Sent <span className="text-ink">{DAY.format(new Date(job.createdAt))}</span>
                    </span>
                    <span className="font-bold text-ink tabular-nums">{printJobPrice(job)}</span>
                    <span className="sm:ml-auto">
                      <Badge tone={badge.tone}>{badge.label}</Badge>
                    </span>
                  </header>
                  <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-[18px]">
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <h2 id={`job-${job.number}`} className="font-serif text-lg font-bold break-words">
                        {job.title}
                      </h2>
                      <p className="text-sm text-ink-2">
                        {job.copies} {job.copies === 1 ? 'copy' : 'copies'}
                      </p>
                    </div>
                    <Link
                      href={printJobHref(job.number, job.token)}
                      className={buttonVariants({ variant: job.status === 'NEEDS_FIX' ? 'default' : 'outline' })}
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
