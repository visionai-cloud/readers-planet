import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';

/** A missing category, book or page inside the store, shown with the store's header and footer. */
export default function StoreNotFound() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-start gap-4 px-4 py-16">
      <h1 className="font-serif text-3xl leading-tight font-bold">We couldn’t find that page</h1>
      <p className="text-lg text-ink-2">The link may be old, or the book may have moved.</p>
      <div className="flex flex-wrap gap-3">
        <Link href="/" className={buttonVariants()}>
          Go to the home page
        </Link>
        <Link href="/books" className={buttonVariants({ variant: 'outline' })}>
          Browse all books
        </Link>
      </div>
    </div>
  );
}
