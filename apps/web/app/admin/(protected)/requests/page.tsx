import type { Metadata } from 'next';
import Link from 'next/link';
import { RequestRow, type StaffBookRequest } from '@/components/admin/content/request-row';
import { adminGet } from '@/lib/admin-session';
import type { SearchParams } from '@/lib/listing';

export const metadata: Metadata = { title: 'Book requests' };

const VIEWS = [
  ['NEW', 'New'],
  ['FOUND', 'Found'],
  ['UNAVAILABLE', 'Can’t get'],
] as const;

type Status = (typeof VIEWS)[number][0];

/** Books customers asked for from the Request a book page: newest first, by what staff have done about them. */
export default async function RequestsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const raw = (await searchParams).status;
  const status: Status = VIEWS.some(([v]) => v === raw) ? (raw as Status) : 'NEW';
  const { items, counts } = await adminGet<{ items: StaffBookRequest[]; counts: Record<Status, number> }>(
    `v1/admin/book-requests?status=${status}`,
  );
  return (
    <div className="flex flex-col gap-6">
      <div className="flex max-w-3xl flex-col gap-2">
        <h1 className="font-serif text-3xl font-bold">Book requests</h1>
        <p className="text-ink-2">
          Customers ask here for books the store doesn’t have. Reply the way each asked, with a price and a date, then
          mark what you found. The 100 most recent are shown.
        </p>
      </div>
      <nav aria-label="Requests by status">
        <ul className="flex flex-wrap gap-2">
          {VIEWS.map(([value, label]) => (
            <li key={value}>
              <Link
                href={`/admin/requests?status=${value}`}
                aria-current={value === status ? 'page' : undefined}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-input bg-surface px-4 text-sm font-semibold hover:bg-soft aria-[current=page]:border-ink aria-[current=page]:bg-ink aria-[current=page]:text-surface"
              >
                {label}
                <span className="tabular-nums">{counts[value]}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {items.length === 0 ? (
        <p className="max-w-3xl rounded-xl border border-line bg-surface p-5">No requests here.</p>
      ) : (
        <ul className="flex max-w-3xl flex-col gap-4">
          {items.map((r) => (
            <RequestRow key={`${r.id}-${r.status}-${r.staffNote}`} request={r} />
          ))}
        </ul>
      )}
    </div>
  );
}
