import type { Metadata } from 'next';
import Link from 'next/link';
import { ImportView } from '@/components/admin/books/import-view';
import { templateHref } from '@/lib/admin-import';

export const metadata: Metadata = { title: 'Import from a spreadsheet' };

/** Import books, editions, prices and stock from a CSV file, checked before anything is saved. */
export default function ImportPage() {
  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="text-sm">
        <Link href="/admin/books" className="text-ink-2 underline-offset-4 hover:underline">
          Books and editions
        </Link>
      </nav>
      <div className="flex max-w-3xl flex-col gap-3">
        <h1 className="font-serif text-3xl font-bold text-balance">Import from a spreadsheet</h1>
        <p className="text-ink-2">
          One row per edition. A row with an ISBN the store already has updates that edition’s price, sale price and
          stock; its other cells are left as they are. A new ISBN, or a row without one, becomes a new edition of the
          book with the same title and author, or a new book.
        </p>
        <ul className="list-disc pl-5 text-sm text-ink-2">
          <li>Leave a cell blank to keep what the store has. Write 0 as the sale price to end a sale.</li>
          <li>
            Separate several authors with a semicolon. Write the category as its path, like non-fiction/self-help.
          </li>
          <li>In Excel, save with File › Save As › “CSV UTF-8 (Comma delimited)”, so Urdu text keeps its letters.</li>
          <li>Up to 2,000 rows a file.</li>
        </ul>
        <p>
          <a
            href={templateHref()}
            download="readers-planet-import-template.csv"
            className="font-semibold underline underline-offset-4"
          >
            Download the template
          </a>
        </p>
      </div>
      <ImportView />
    </div>
  );
}
