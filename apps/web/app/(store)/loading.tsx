import { Skeleton } from '@/components/ui/skeleton';

/**
 * Shown while a store page renders. It is also the boundary that link prefetching stops at: prefetching a book or
 * category page fetches only this, not the page and its API calls.
 */
export default function StoreLoading() {
  return (
    <div role="status" className="mx-auto max-w-[1280px] px-4 pt-7 lg:px-8 lg:pt-14">
      <span className="sr-only">Loading…</span>
      <Skeleton className="h-7 w-48" />
      <div className="mt-4 flex gap-4 overflow-hidden lg:grid lg:grid-cols-6 lg:gap-6">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex w-[140px] shrink-0 flex-col gap-2 lg:w-auto">
            <Skeleton className="aspect-[2/3] w-full rounded-[2px_4px_4px_2px]" />
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        ))}
      </div>
    </div>
  );
}
