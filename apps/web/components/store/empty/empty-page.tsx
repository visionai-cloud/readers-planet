import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * A page with nothing to show: what happened and the ways on, beside a drawing (above it on phones). `inset`: inside
 * a page that has its own margins (the account). `ownSearch`: it has the search box, so the header's steps aside.
 * `resultsBelow`: there is something under it after all, so phones go without the drawing.
 */
export function EmptyPage({
  title,
  drawing,
  children,
  inset = false,
  ownSearch = false,
  resultsBelow = false,
}: {
  title: ReactNode;
  drawing: ReactNode;
  children: ReactNode;
  inset?: boolean;
  ownSearch?: boolean;
  resultsBelow?: boolean;
}) {
  return (
    <div
      data-own-search={ownSearch || undefined}
      className={cn(
        'grid gap-2 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-center lg:gap-10',
        inset ? 'py-2' : 'mx-auto max-w-[1280px] px-4 pt-4 pb-[52px] lg:px-8 lg:pt-10 lg:pb-[76px]',
        resultsBelow && 'pb-9 lg:pb-14',
      )}
    >
      <div className="min-w-0">
        <h1
          className={cn(
            'font-serif text-[38px] leading-[1.03] font-[650] tracking-[-0.022em] text-balance [overflow-wrap:anywhere]',
            inset ? 'lg:text-[46px]' : 'lg:text-[58px]',
          )}
        >
          {title}
        </h1>
        {children}
      </div>
      <div
        className={cn(
          'mx-auto w-full max-w-[400px] max-lg:order-first lg:max-w-none',
          resultsBelow && 'max-lg:hidden lg:max-w-[460px]',
        )}
      >
        {drawing}
      </div>
    </div>
  );
}

/** What happened, in a sentence under the title. */
export const EmptyText = ({ children }: { children: ReactNode }) => (
  <p className="mt-3 max-w-[460px] text-[17px] text-ink-3 lg:mt-[18px] lg:text-[19px]">{children}</p>
);
