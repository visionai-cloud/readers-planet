import type { Metadata } from 'next';
import Link from 'next/link';
import { SupplierEditor } from '@/components/admin/catalog/supplier-editor';
import { SUPPLIERS_PATH } from '@/lib/admin-taxonomy';

export const metadata: Metadata = { title: 'Add a supplier' };

/** A new supplier, with how to reach them. */
export default function NewSupplierPage() {
  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="text-sm">
        <Link href={SUPPLIERS_PATH} className="text-ink-2 underline-offset-4 hover:underline">
          Suppliers
        </Link>
      </nav>
      <h1 className="font-serif text-3xl font-bold text-balance">Add a supplier</h1>
      <SupplierEditor />
    </div>
  );
}
