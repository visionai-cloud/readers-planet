import type { AdminContributor, AdminDirectory } from '@rp/shared/catalog-admin';
import type { Metadata } from 'next';
import type { DuplicatePair } from '@rp/shared/duplicates';
import Link from 'next/link';
import { Badge } from '@/components/admin/badge';
import { Directory } from '@/components/admin/catalog/directory';
import { PossibleDuplicates } from '@/components/admin/catalog/possible-duplicates';
import { AUTHORS_PATH, directoryApiPath, directoryHref, parsePeopleQuery } from '@/lib/admin-taxonomy';
import { cn } from '@/lib/utils';
import { adminGet } from '@/lib/admin-session';
import type { SearchParams } from '@/lib/listing';

export const metadata: Metadata = { title: 'Authors and people' };

/** Everyone credited on books (authors, translators, editors…), alphabetically, with how many books credit them. */
export default async function AuthorsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const query = parsePeopleQuery(await searchParams);
  const views = [
    { label: 'Everyone', missing: undefined },
    { label: 'No photo yet', missing: 'photo' as const },
    { label: 'No bio yet', missing: 'bio' as const },
  ];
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
        keep={{ missing: query.missing }}
        emptyFiltered={query.missing === 'bio' ? 'Everyone has a bio.' : 'Everyone has a photo.'}
        filters={
          <nav aria-label="Show" className="flex flex-wrap gap-2">
            {views.map((v) => (
              <Link
                key={v.label}
                href={directoryHref(AUTHORS_PATH, { ...query, missing: v.missing, page: 1 })}
                aria-current={query.missing === v.missing ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-9 items-center rounded-full border px-3.5 text-sm font-semibold',
                  query.missing === v.missing
                    ? 'border-ink bg-ink text-paper'
                    : 'border-input bg-surface hover:bg-soft',
                )}
              >
                {v.label}
              </Link>
            ))}
          </nav>
        }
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
          {
            header: 'Photo',
            cell: (p) => (p.photoPath ? <Badge tone="ok">Yes</Badge> : <Badge tone="warn">Missing</Badge>),
          },
          { header: 'Bio', cell: (p) => (p.bio ? <Badge tone="ok">Yes</Badge> : <Badge tone="warn">Missing</Badge>) },
          { header: 'Books', numeric: true, cell: (p) => p.workCount },
        ]}
      />
    </div>
  );
}
