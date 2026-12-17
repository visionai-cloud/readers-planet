'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { reportError } from '@/lib/report-error';

/** An admin page whose data didn't load (the API failed or is unreachable). The admin's header stays. */
export default function AdminError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => void reportError(error), [error]);
  return (
    <div className="flex max-w-xl flex-col items-start gap-4">
      <h1 className="font-serif text-3xl leading-tight font-bold">This page didn’t load</h1>
      <p className="text-lg text-ink-2">The store’s server couldn’t be reached just now. Try again in a moment.</p>
      <Button onClick={() => retry()}>Try again</Button>
    </div>
  );
}
