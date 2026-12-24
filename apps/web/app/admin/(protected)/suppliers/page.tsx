import type { AdminDirectory, AdminSupplier } from '@rp/shared/catalog-admin';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Directory } from '@/components/admin/catalog/directory';
import { buttonVariants } from '@/components/ui/button';
import { directoryApiPath, parseDirectoryQuery, SUPPLIERS_PATH } from '@/lib/admin-taxonomy';
import { adminGet } from '@/lib/admin-session';
import type { SearchParams } from '@/lib/listing';

export const metadata: Metadata = { title: 'Suppliers' };

/** Where the shop buys its books, alphabetically, with how many editions come from each. Staff only. */
export default async function SuppliersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const query = parseDirectoryQuery(await searchParams);
  const list = await adminGet<AdminDirectory<AdminSupplier>>(directoryApiPath('suppliers', query));
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex max-w-3xl flex-col gap-1">
          <h1 className="font-serif text-3xl font-bold text-balance">Suppliers</h1>
          <p className="text-ink-2">
            Where you buy each edition: a publisher, an importer or a distributor. Only staff see this; each new edition
            names its supplier in the book’s editor.
          </p>
        </div>
        <Link href={`${SUPPLIERS_PATH}/new`} className={buttonVariants({ size: 'sm' })}>
          Add a supplier
        </Link>
      </div>
      <Directory
        base={SUPPLIERS_PATH}
        query={query}
        list={list}
        noun={['supplier', 'suppliers']}
        placeholder="Name, contact person or city…"
        editHref={(id) => `${SUPPLIERS_PATH}/${id}`}
        columns={[
          {
            header: 'Contact',
            cell: (s) =>
              s.contactName || s.phone ? (
                <span className="flex flex-col">
                  {s.contactName && <span>{s.contactName}</span>}
                  {s.phone && <span className="text-ink-3 tabular-nums">{s.phone}</span>}
                </span>
              ) : null,
          },
          { header: 'City', cell: (s) => s.city },
          { header: 'Publisher', cell: (s) => s.publisher?.name ?? null },
          { header: 'Editions', numeric: true, cell: (s) => s.editionCount },
        ]}
      />
    </div>
  );
}
