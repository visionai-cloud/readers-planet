import { formatPKR } from '@rp/shared';
import type { PaymentMethod } from '@rp/shared/checkout';
import {
  MIN_CITY_SENT,
  REPORT_PERIOD_LABELS,
  REPORT_PERIODS,
  reportQuerySchema,
  type AdminReport,
} from '@rp/shared/reports';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { BookCover } from '@/components/store/book-cover';
import {
  changeTone,
  percentChange,
  pointsChange,
  rangeLabel,
  reportsHref,
  share,
  type Change,
} from '@/lib/admin-reports';
import { adminGet } from '@/lib/admin-session';
import { bookHref } from '@/lib/routes';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Reports' };

type Props = { searchParams: Promise<{ period?: string | string[] }> };

const PAYMENT: Record<PaymentMethod, string> = {
  COD: 'Cash on delivery',
  BANK_TRANSFER: 'Bank transfer',
  JAZZCASH: 'JazzCash',
  EASYPAISA: 'Easypaisa',
};
const count = new Intl.NumberFormat('en');

/**
 * Reports (design: admin/reports.html): a period's sales, orders, print-on-demand sales and returned parcels against
 * the period before; cash-on-delivery orders from placed to paid; how customers pay; returns by city; the top books.
 * Bars are CSS only (no chart library in the admin's bundle), each with its figure beside it.
 */
export default async function ReportsPage({ searchParams }: Props) {
  const asked = (await searchParams).period;
  const parsed = reportQuerySchema.safeParse({ period: typeof asked === 'string' ? asked : undefined });
  const period = parsed.success ? parsed.data.period : '30d';
  const r = await adminGet<AdminReport>(`v1/admin/reports?period=${period}`);
  const f = r.codFunnel;
  const allPaying = r.payments.reduce((sum, p) => sum + p.orders, 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-serif text-[28px] font-bold">Reports</h1>
          <p className="text-sm text-ink-2">
            {rangeLabel(r.current)}, compared with {rangeLabel(r.previous)}. Orders count by the day they were placed.
          </p>
        </div>
        <nav aria-label="Period" className="flex flex-wrap gap-1 rounded-[10px] border border-line bg-surface p-1">
          {REPORT_PERIODS.map((p) => (
            <Link
              key={p}
              href={reportsHref(p)}
              aria-current={p === period ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-10 items-center rounded-lg px-3.5 text-sm font-semibold hover:bg-soft',
                p === period && 'bg-ink text-paper hover:bg-ink',
              )}
            >
              {REPORT_PERIOD_LABELS[p]}
            </Link>
          ))}
        </nav>
      </div>

      <ul aria-label="Figures" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Tile
          label="Sales"
          value={formatPKR(r.sales.now)}
          note="Orders not cancelled"
          change={percentChange(r.sales)}
          upIsGood
        />
        <Tile label="Orders" value={count.format(r.orders.now)} change={percentChange(r.orders)} upIsGood />
        <Tile
          label="Print-on-demand sales"
          value={formatPKR(r.printSales.now)}
          note="Jobs paid"
          change={percentChange(r.printSales)}
          upIsGood
        />
        <Tile
          label="Returned to origin"
          value={r.returned.now == null ? '—' : `${r.returned.now}%`}
          note="Of orders sent"
          change={pointsChange(r.returned.now, r.returned.before)}
          upIsGood={false}
        />
      </ul>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Cash-on-delivery orders: from placed to paid">
          {f.placed === 0 ? (
            <Nothing>No cash-on-delivery orders in these days.</Nothing>
          ) : (
            <Bars
              label="Cash-on-delivery orders, by how far they got"
              rows={[
                { label: 'Placed', value: f.placed },
                { label: 'Confirmed by phone or WhatsApp', value: f.confirmed },
                { label: 'Shipped', value: f.shipped },
                { label: 'Delivered and paid', value: f.delivered },
                { label: 'Refused or returned', value: f.returned, bad: true },
              ]}
              whole={f.placed}
            />
          )}
        </Card>
        <Card title="How customers pay">
          {allPaying === 0 ? (
            <Nothing>No orders in these days.</Nothing>
          ) : (
            <Bars
              label="Orders, by how they pay"
              rows={r.payments.map((p) => ({ label: PAYMENT[p.method], value: p.orders }))}
              whole={allPaying}
            />
          )}
        </Card>
      </div>

      <Card title="Returned to origin by city">
        {r.returnsByCity.length === 0 ? (
          <Nothing>
            No city had {MIN_CITY_SENT} cash-on-delivery parcels sent in these days yet: fewer would be too few to
            compare.
          </Nothing>
        ) : (
          <>
            <p id="cities-note" className="px-[18px] pt-3 text-xs text-ink-3">
              Cities with {MIN_CITY_SENT} or more cash-on-delivery parcels sent, the highest share returned first.
            </p>
            <table aria-describedby="cities-note" className="w-full text-left text-sm">
              <caption className="sr-only">Cash-on-delivery parcels returned, by city</caption>
              <thead className="border-b border-line text-xs text-ink-2">
                <tr>
                  <th scope="col" className="py-2.5 pr-2 pl-[18px] font-bold">
                    City
                  </th>
                  <th scope="col" className="px-2 py-2.5 text-right font-bold">
                    Sent
                  </th>
                  <th scope="col" className="px-2 py-2.5 text-right font-bold">
                    Returned
                  </th>
                  <th scope="col" className="py-2.5 pr-[18px] pl-2 text-right font-bold">
                    Share
                  </th>
                </tr>
              </thead>
              <tbody>
                {r.returnsByCity.map((c) => (
                  <tr key={c.city} className="border-b border-line last:border-b-0">
                    <th scope="row" className="py-2.5 pr-2 pl-[18px] font-semibold break-words">
                      {c.city}
                    </th>
                    <td className="px-2 py-2.5 text-right tabular-nums">{count.format(c.sent)}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{count.format(c.returned)}</td>
                    <td className="py-2.5 pr-[18px] pl-2 text-right font-bold tabular-nums">
                      {share(c.returned, c.sent)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </Card>

      <Card title="Top books">
        {r.topBooks.length === 0 ? (
          <Nothing>No orders in these days.</Nothing>
        ) : (
          <table className="w-full text-left text-sm">
            <caption className="sr-only">The books with the most copies ordered in these days</caption>
            <thead className="border-b border-line text-xs text-ink-2">
              <tr>
                <th scope="col" className="py-2.5 pr-2 pl-[18px] font-bold">
                  Book
                </th>
                <th scope="col" className="px-2 py-2.5 text-right font-bold">
                  Copies
                </th>
                <th scope="col" className="py-2.5 pr-[18px] pl-2 text-right font-bold">
                  Sales
                </th>
              </tr>
            </thead>
            <tbody>
              {r.topBooks.map((b) => (
                <tr key={b.slug} className="border-b border-line last:border-b-0">
                  <th scope="row" className="py-2 pr-2 pl-[18px] font-semibold">
                    <span className="flex items-center gap-3">
                      <span className="w-8 shrink-0">
                        <BookCover
                          slug={b.slug}
                          title={b.title}
                          titleUr={null}
                          coverPath={b.coverPath}
                          sizes="32px"
                          bare
                        />
                      </span>
                      <Link href={bookHref(b.slug)} className="min-w-0 break-words underline-offset-2 hover:underline">
                        {b.title}
                      </Link>
                    </span>
                  </th>
                  <td className="px-2 py-2 text-right tabular-nums">{count.format(b.copies)}</td>
                  <td className="py-2 pr-[18px] pl-2 text-right font-bold whitespace-nowrap tabular-nums">
                    {formatPKR(b.salesPaisa)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

const TONE = { good: 'text-ok-ink', bad: 'text-bad', flat: 'text-ink-3' } as const;

/** A figure, and how it moved against the period before: green when that's good news, red when not. */
function Tile({
  label,
  value,
  note,
  change,
  upIsGood,
}: {
  label: string;
  value: string;
  note?: string;
  change: Change | null;
  upIsGood: boolean;
}) {
  return (
    <li className="flex flex-col gap-0.5 rounded-xl border border-line bg-surface px-[18px] py-3.5">
      <span className="text-[13px] font-semibold text-ink-3">{label}</span>
      <span className="text-[26px] font-extrabold tabular-nums">{value}</span>
      <span className="flex flex-wrap items-baseline gap-x-2 text-xs text-ink-3">
        {change ? (
          <span className={cn('font-bold tabular-nums', TONE[changeTone(change, upIsGood)])}>
            {change.text}
            <span className="sr-only"> against the period before</span>
          </span>
        ) : (
          <span>Nothing to compare with</span>
        )}
        {note && <span>{note}</span>}
      </span>
    </li>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  const id = `report-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return (
    <section aria-labelledby={id} className="min-w-0 overflow-hidden rounded-xl border border-line bg-surface">
      <h2 id={id} className="border-b border-line px-[18px] py-3.5 font-sans text-base font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Nothing({ children }: { children: ReactNode }) {
  return <p className="px-[18px] py-6 text-sm text-ink-3">{children}</p>;
}

/** One bar a row, as a share of `whole`, with the count and share written beside it (the bars add nothing unread). */
function Bars({
  label,
  rows,
  whole,
}: {
  label: string;
  rows: { label: string; value: number; bad?: boolean }[];
  whole: number;
}) {
  return (
    <ul aria-label={label} className="flex flex-col gap-3 px-[18px] py-4">
      {rows.map((row) => {
        const part = share(row.value, whole);
        return (
          <li key={row.label} className="flex flex-col gap-1.5">
            <span className="flex justify-between gap-3 text-sm">
              <span>{row.label}</span>
              <b className="tabular-nums">
                {count.format(row.value)} <span className="font-medium text-ink-3">({part}%)</span>
              </b>
            </span>
            <span aria-hidden className="block h-2 rounded-full bg-soft">
              <span
                className={cn('block h-full rounded-full', row.bad ? 'bg-bad' : 'bg-ink')}
                // Something, however little, shows.
                style={{ width: `${row.value > 0 ? Math.max(part, 1) : 0}%` }}
              />
            </span>
          </li>
        );
      })}
    </ul>
  );
}
