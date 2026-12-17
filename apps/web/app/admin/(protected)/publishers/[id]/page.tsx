import type { AdminPublisher } from '@rp/shared/catalog-admin';
import type { Metadata } from 'next';
import Link from 'next/link';
import { cache } from 'react';
import { PublisherEditor } from '@/components/admin/catalog/publisher-editor';
import { PUBLISHERS_PATH } from '@/lib/admin-taxonomy';
import { adminGetById } from '@/lib/admin-session';

type Props = { params: Promise<{ id: string }> };

const load = cache((id: string) => adminGetById<AdminPublisher>((id) => `v1/admin/catalog/publishers/${id}`, id));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await load((await params).id)).name };
}

/** One publisher: their names and address part. */
export default async function EditPublisherPage({ params }: Props) {
  const publisher = await load((await params).id);
  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="text-sm">
        <Link href={PUBLISHERS_PATH} className="text-ink-2 underline-offset-4 hover:underline">
          Publishers
        </Link>
      </nav>
      <div className="flex flex-col gap-1">
        <h1 className="font-serif text-3xl font-bold text-balance break-words">{publisher.name}</h1>
        <p className="text-ink-2">
          Named on {publisher.editionCount === 1 ? '1 edition' : `${publisher.editionCount} editions`}
        </p>
      </div>
      <PublisherEditor key={publisher.id} publisher={publisher} />
    </div>
  );
}
