'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { reportError } from '@/lib/report-error';

/** Shown when the API fails or is unreachable while rendering a store page. */
export default function StoreError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => void reportError(error), [error]);
  return (
    <div className="mx-auto flex max-w-[1280px] flex-col items-start gap-5 px-4 py-14 lg:px-8 lg:py-24">
      <h1 className="font-serif text-[38px] leading-[1.03] font-[650] tracking-[-0.022em] text-balance lg:text-[58px]">
        This page didn’t load
      </h1>
      <p className="text-[17px] text-ink-3 lg:text-[19px]">
        The catalog couldn’t be reached just now. Try again in a moment.
      </p>
      <Button onClick={() => retry()}>Try again</Button>
    </div>
  );
}
