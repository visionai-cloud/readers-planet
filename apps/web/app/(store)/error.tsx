'use client';

import { Button } from '@/components/ui/button';

/** Shown when the API fails or is unreachable while rendering a store page. */
export default function StoreError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-start gap-4 px-4 py-16">
      <h1 className="font-serif text-3xl leading-tight font-bold">This page didn’t load</h1>
      <p className="text-lg text-ink-2">The catalog couldn’t be reached just now. Try again in a moment.</p>
      <Button onClick={() => retry()}>Try again</Button>
    </div>
  );
}
