import { formatPKR, formatPakistaniMobile } from '@rp/shared';
import {
  PRINT_BOARD_COLUMN_MAX,
  PRINT_BOARD_STAGES,
  printJobLabel,
  type PrintBoard,
  type PrintBoardStage,
  type PrintStatus,
  type StaffPrintJobCard,
} from '@rp/shared/print';
import type { Metadata } from 'next';
import Link from 'next/link';
import { orderTime } from '@/lib/admin-orders';
import { boardCard } from '@/lib/admin-print';
import { adminGet } from '@/lib/admin-session';
import type { SearchParams } from '@/lib/listing';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Print jobs' };

const STAGES: Record<PrintBoardStage, string> = {
  RECEIVED: 'To check',
  NEEDS_FIX: 'Waiting for a new file',
  AWAITING_PAYMENT: 'Awaiting payment',
  PRINTING: 'Printing',
  SHIPPED: 'With the courier',
};
/** Finished jobs: lists of their own, off the board. */
const DONE: [PrintStatus, string][] = [
  ['DELIVERED', 'Delivered'],
  ['CANCELLED', 'Cancelled'],
];

const TAB =
  '-mb-px flex min-h-11 items-center gap-2 border-b-[3px] border-transparent px-3 text-sm font-semibold whitespace-nowrap text-ink-3 hover:text-ink aria-[current=page]:border-marigold aria-[current=page]:text-ink';

/**
 * Print-on-demand jobs (design: admin/print-jobs.html): the ones still being worked as a board, one column per stage,
 * oldest first; delivered and cancelled ones as lists. Each card opens the job, where staff move it on.
 */
export default async function PrintJobsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const raw = (await searchParams).status;
  const done = DONE.find(([s]) => s === raw)?.[0];
  const [board, list] = await Promise.all([
    adminGet<PrintBoard>('v1/admin/print/board'),
    done ? adminGet<{ items: StaffPrintJobCard[] }>(`v1/admin/print/jobs?status=${done}`) : Promise.resolve(null),
  ]);
  const { counts } = board;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-serif text-[28px] font-bold">Print jobs</h1>
          <p className="text-sm text-ink-3">
            Every print-on-demand job, from file check to delivery, oldest first. Marked cards have files to check.
          </p>
        </div>
        <Link
          href="/admin/print/rates"
          className="inline-flex h-[38px] items-center rounded-lg border border-line-strong bg-surface px-3.5 text-sm font-bold hover:border-ink"
        >
          Print rates
        </Link>
      </div>

      <nav aria-label="Print jobs" className="overflow-x-auto">
        <ul className="flex gap-1 border-b border-line">
          <li>
            <Link href="/admin/print" aria-current={done ? undefined : 'page'} className={TAB}>
              In progress
              <span className="rounded-full bg-soft px-2 text-xs leading-5 tabular-nums">
                {PRINT_BOARD_STAGES.reduce((n, s) => n + counts[s], 0)}
              </span>
            </Link>
          </li>
          {DONE.map(([s, label]) => (
            <li key={s}>
              <Link href={`/admin/print?status=${s}`} aria-current={s === done ? 'page' : undefined} className={TAB}>
                {label}
                <span className="rounded-full bg-soft px-2 text-xs leading-5 tabular-nums">{counts[s]}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {list ? <FinishedJobs items={list.items} /> : <Board board={board} />}
    </div>
  );
}

function Board({ board }: { board: PrintBoard }) {
  const now = new Date();
  return (
    // Phones: one column at a time, swiped across. Wide screens: every stage side by side.
    <div className="relative -mx-4 grid snap-x snap-mandatory auto-cols-[80vw] grid-flow-col gap-2.5 overflow-x-auto scroll-px-4 px-4 pb-2 sm:auto-cols-[minmax(220px,1fr)] lg:mx-0 lg:px-0">
      {PRINT_BOARD_STAGES.map((stage) => {
        const jobs = board.columns[stage];
        const total = board.counts[stage];
        return (
          <section
            key={stage}
            aria-labelledby={`stage-${stage}`}
            className="flex snap-start flex-col gap-2 rounded-xl bg-[#eceef2] p-2.5"
          >
            <h2 id={`stage-${stage}`} className="flex justify-between px-0.5 text-[13px] font-extrabold">
              {STAGES[stage]}
              <span className="tabular-nums">
                {total}
                <span className="sr-only"> {total === 1 ? 'job' : 'jobs'}</span>
              </span>
            </h2>
            {jobs.length === 0 ? (
              <p className="px-0.5 text-[13px] text-ink-3">None</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {jobs.map((j) => {
                  const c = boardCard(j, now);
                  return (
                    <li key={j.id}>
                      <Link
                        href={`/admin/print/${j.id}`}
                        className={cn(
                          'flex flex-col gap-1 rounded-[10px] border border-line bg-surface p-2.5 text-[13px] hover:border-ink',
                          c.attention && 'border-2 border-bad hover:border-bad',
                        )}
                      >
                        <strong className="break-words">
                          {printJobLabel(j.number)} · {j.title}
                        </strong>
                        <span className="text-ink-2">{c.book}</span>
                        <span className="text-ink-3">
                          {j.customerName}, {j.city}
                        </span>
                        <span className={cn('font-semibold', c.attention ? 'text-bad' : 'text-ink-2')}>{c.note}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
            {total > jobs.length && (
              <p className="px-0.5 text-xs text-ink-3">Showing the oldest {PRINT_BOARD_COLUMN_MAX}.</p>
            )}
          </section>
        );
      })}
    </div>
  );
}

function FinishedJobs({ items }: { items: StaffPrintJobCard[] }) {
  if (items.length === 0) return <p className="text-ink-2">No print jobs here.</p>;
  return (
    <ul className="overflow-hidden rounded-xl border border-line bg-surface">
      {items.map((j) => (
        <li key={j.id} className="border-b border-line last:border-b-0">
          <Link
            href={`/admin/print/${j.id}`}
            className="flex flex-wrap items-center gap-x-6 gap-y-1 px-4 py-3 hover:bg-soft"
          >
            <span className="min-w-0 flex-1">
              <strong>
                {printJobLabel(j.number)} · {j.title}
              </strong>
              <span className="block text-[13px] text-ink-3">
                {j.customerName} · {formatPakistaniMobile(j.phone)} · {j.city} · {orderTime(j.createdAt)}
              </span>
            </span>
            <span className="text-sm text-ink-2">
              {j.spec.copies} × {j.spec.pages} pp, {j.spec.size}, {j.spec.binding}
            </span>
            <span className="font-bold tabular-nums">{formatPKR(j.finalPaisa ?? j.quotedPaisa)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
