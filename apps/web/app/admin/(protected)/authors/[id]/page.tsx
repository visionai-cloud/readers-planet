import type { AdminContributorDetail } from '@rp/shared/catalog-admin';
import type { Metadata } from 'next';
import Link from 'next/link';
import { cache } from 'react';
import { PersonEditor } from '@/components/admin/catalog/person-editor';
import { PhotoField } from '@/components/admin/catalog/photo-field';
import { buttonVariants } from '@/components/ui/button';
import { AUTHORS_PATH } from '@/lib/admin-taxonomy';
import { adminGetById } from '@/lib/admin-session';
import { authorHref } from '@/lib/routes';

type Props = { params: Promise<{ id: string }> };

const load = cache((id: string) =>
  adminGetById<AdminContributorDetail>((id) => `v1/admin/catalog/contributors/${id}`, id),
);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await load((await params).id)).name };
}

/** One person: their photo, names, page address, bio and other spellings. */
export default async function EditPersonPage({ params }: Props) {
  const person = await load((await params).id);
  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="text-sm">
        <Link href={AUTHORS_PATH} className="text-ink-2 underline-offset-4 hover:underline">
          Authors and people
        </Link>
      </nav>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-serif text-3xl font-bold text-balance break-words">{person.name}</h1>
          <p className="text-ink-2">Credited on {person.workCount === 1 ? '1 book' : `${person.workCount} books`}</p>
        </div>
        {person.hasStorePage && (
          <a
            href={authorHref(person.slug)}
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            View on the store<span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}
      </div>
      <PhotoField key={`photo-${person.id}`} person={person} />
      <PersonEditor key={person.id} person={person} />
    </div>
  );
}
