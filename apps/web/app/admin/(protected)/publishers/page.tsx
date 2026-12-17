import type { AdminDirectory, AdminPublisher } from '@rp/shared/catalog-admin';
import type { Metadata } from 'next';
import { Directory } from '@/components/admin/catalog/directory';
import { directoryApiPath, parseDirectoryQuery, PUBLISHERS_PATH } from '@/lib/admin-taxonomy';
import { adminGet } from '@/lib/admin-session';
import type { SearchParams } from '@/lib/listing';

export const metadata: Metadata = { title: 'Publishers' };

/** Every publisher, alphabetically, with how many editions name them. */
export default async function PublishersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const query = parseDirectoryQuery(await searchParams);
  const list = await adminGet<AdminDirectory<AdminPublisher>>(directoryApiPath('publishers', query));
  return (
    <div className="flex flex-col gap-6">
      <div className="flex max-w-3xl flex-col gap-1">
        <h1 className="font-serif text-3xl font-bold text-balance">Publishers</h1>
        <p className="text-ink-2">
          Publishers named on editions. Fix a name here; each edition’s publisher is chosen in the book’s editor.
        </p>
      </div>
      <Directory
        base={PUBLISHERS_PATH}
        query={query}
        list={list}
        noun={['publisher', 'publishers']}
        placeholder="Publisher name…"
        editHref={(id) => `${PUBLISHERS_PATH}/${id}`}
        columns={[
          {
            header: 'Urdu name',
            cell: (p) =>
              p.nameUr ? (
                <span lang="ur" dir="rtl" className="font-urdu">
                  {p.nameUr}
                </span>
              ) : null,
          },
          { header: 'Editions', numeric: true, cell: (p) => p.editionCount },
        ]}
      />
    </div>
  );
}
