import type { AdminContributor, AdminDirectory } from '@rp/shared/catalog-admin';
import type { Metadata } from 'next';
import type { DuplicatePair } from '@rp/shared/duplicates';
import { Directory } from '@/components/admin/catalog/directory';
import { PossibleDuplicates } from '@/components/admin/catalog/possible-duplicates';
import { AUTHORS_PATH, directoryApiPath, parseDirectoryQuery } from '@/lib/admin-taxonomy';
import { adminGet } from '@/lib/admin-session';
import type { SearchParams } from '@/lib/listing';

export const metadata: Metadata = { title: 'Authors and people' };

/** Everyone credited on books (authors, translators, editors…), alphabetically, with how many books credit them. */
export default async function AuthorsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const query = parseDirectoryQuery(await searchParams);
  const [list, { pairs }] = await Promise.all([
    adminGet<AdminDirectory<AdminContributor>>(directoryApiPath('contributors', query)),
    adminGet<{ pairs: DuplicatePair[] }>('v1/admin/catalog/contributors/duplicates'),
  ]);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex max-w-3xl flex-col gap-1">
        <h1 className="font-serif text-3xl font-bold text-balance">Authors and people</h1>
        <p className="text-ink-2">
          Authors, translators and everyone else credited on a book. Fix a name or add other spellings here; each book’s
          editor says who is credited on it.
        </p>
      </div>
      {pairs.length > 0 && <PossibleDuplicates pairs={pairs} />}
      <Directory
        base={AUTHORS_PATH}
        query={query}
        list={list}
        noun={['person', 'people']}
        placeholder="Name or other spelling…"
        editHref={(id) => `${AUTHORS_PATH}/${id}`}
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
          { header: 'Books', numeric: true, cell: (p) => p.workCount },
        ]}
      />
    </div>
  );
}
