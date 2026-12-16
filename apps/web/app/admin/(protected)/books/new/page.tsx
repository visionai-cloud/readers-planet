import type { AdminCategory } from '@rp/shared/catalog-admin';
import type { Metadata } from 'next';
import Link from 'next/link';
import { WorkFormView } from '@/components/admin/books/work-form';
import { adminGet } from '@/lib/admin-session';

export const metadata: Metadata = { title: 'Add a book' };

/** A new book: its own details first; editions (price, stock) are added on the book's page once it's saved. */
export default async function NewBookPage() {
  const { categories } = await adminGet<{ categories: AdminCategory[] }>('v1/admin/catalog/categories');
  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="text-sm">
        <Link href="/admin/books" className="text-ink-2 underline-offset-4 hover:underline">
          Books and editions
        </Link>
      </nav>
      <div className="flex flex-col gap-1">
        <h1 className="font-serif text-3xl font-bold">Add a book</h1>
        <p className="text-ink-2">Start with the book itself. You’ll add its editions, with price and stock, next.</p>
      </div>
      <WorkFormView categories={categories} />
    </div>
  );
}
