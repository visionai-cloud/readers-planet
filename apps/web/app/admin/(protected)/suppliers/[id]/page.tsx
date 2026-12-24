import type { AdminSupplier } from '@rp/shared/catalog-admin';
import type { Metadata } from 'next';
import Link from 'next/link';
import { cache } from 'react';
import { SupplierEditor } from '@/components/admin/catalog/supplier-editor';
import { SUPPLIERS_PATH } from '@/lib/admin-taxonomy';
import { adminGetById } from '@/lib/admin-session';

type Props = { params: Promise<{ id: string }> };

const load = cache((id: string) => adminGetById<AdminSupplier>((id) => `v1/admin/catalog/suppliers/${id}`, id));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await load((await params).id)).name };
}

/** One supplier: their name, how to reach them, and the books that come from them. */
export default async function EditSupplierPage({ params }: Props) {
  const supplier = await load((await params).id);
  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="text-sm">
        <Link href={SUPPLIERS_PATH} className="text-ink-2 underline-offset-4 hover:underline">
          Suppliers
        </Link>
      </nav>
      <div className="flex flex-col gap-1">
        <h1 className="font-serif text-3xl font-bold text-balance break-words">{supplier.name}</h1>
        <p className="text-ink-2">
          {supplier.publisher ? `The publisher ${supplier.publisher.name}. ` : ''}
          Supplies {supplier.editionCount === 1 ? '1 edition' : `${supplier.editionCount} editions`}
        </p>
      </div>
      <SupplierEditor key={supplier.id} supplier={supplier} />
    </div>
  );
}
