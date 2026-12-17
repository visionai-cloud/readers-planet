import { formatPKR, formatPakistaniMobile } from '@rp/shared';
import { PRINT_STATUS_LABELS, printJobLabel, type CustomerPrintJob, type PrintStatus } from '@rp/shared/print';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge } from '@/components/admin/badge';
import { orderTime } from '@/lib/admin-orders';
import { adminGet } from '@/lib/admin-session';
import type { SearchParams } from '@/lib/listing';

export const metadata: Metadata = { title: 'Print jobs' };

const VIEWS: [PrintStatus, string][] = [
  ['RECEIVED', 'To check'],
  ['NEEDS_FIX', 'Waiting for a file'],
  ['AWAITING_PAYMENT', 'Awaiting payment'],
  ['PRINTING', 'Printing'],
  ['SHIPPED', 'Shipped'],
  ['DELIVERED', 'Delivered'],
  ['CANCELLED', 'Cancelled'],
];
const TONE: Record<PrintStatus, 'warn' | 'bad' | 'info' | 'ok' | 'neutral'> = {
  RECEIVED: 'warn',
  NEEDS_FIX: 'bad',
  AWAITING_PAYMENT: 'info',
  PRINTING: 'info',
  SHIPPED: 'info',
  DELIVERED: 'ok',
  CANCELLED: 'neutral',
};

type Row = CustomerPrintJob & { id: string; customerName: string; phone: string };

/** Every print-on-demand job, by stage (design: design/admin/print-jobs.html). */
export default async function PrintJobsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const raw = (await searchParams).status;
  const status = VIEWS.find(([v]) => v === raw)?.[0] ?? 'RECEIVED';
  const { items, counts } = await adminGet<{ items: Row[]; counts: Record<PrintStatus, number> }>(
    `v1/admin/print/jobs?status=${status}`,
  );
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-serif text-[28px] font-bold">Print jobs</h1>
          <p className="text-sm text-ink-3">Every print-on-demand job, from file check to delivery.</p>
        </div>
        <Link
          href="/admin/print/rates"
          className="inline-flex h-[38px] items-center rounded-lg border border-line-strong bg-surface px-3.5 text-sm font-bold hover:border-ink"
        >
          Print rates
        </Link>
      </div>
      <section aria-label="Print jobs" className="overflow-hidden rounded-xl border border-line bg-surface">
        <nav aria-label="Print job stages" className="overflow-x-auto px-3">
          <ul className="flex gap-1 border-b border-line">
            {VIEWS.map(([v, label]) => (
              <li key={v}>
                <Link
                  href={`/admin/print?status=${v}`}
                  aria-current={v === status ? 'page' : undefined}
                  className="-mb-px flex min-h-11 items-center gap-2 border-b-[3px] border-transparent px-3 text-sm font-semibold whitespace-nowrap text-ink-3 hover:text-ink aria-[current=page]:border-marigold aria-[current=page]:text-ink"
                >
                  {label}
                  <span className="rounded-full bg-soft px-2 text-xs leading-5 tabular-nums">{counts[v]}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        {items.length === 0 ? (
          <p className="p-5 text-ink-2">No print jobs here.</p>
        ) : (
          <ul>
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
                  {j.status === 'RECEIVED' && !j.files.interior ? (
                    <Badge tone="neutral">No file yet</Badge>
                  ) : (
                    <Badge tone={TONE[j.status]}>{PRINT_STATUS_LABELS[j.status]}</Badge>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
