import type { ComponentProps, ReactNode } from 'react';
import { BookCover } from '@/components/store/book-cover';
import { cn } from '@/lib/utils';
import styles from './slip.module.css';

/**
 * The order written on a slip of paper: the summary beside the cart and the checkout, and the books on the order page
 * (`main`: there it is part of the page, not beside it).
 */
export function Slip({ main = false, className, ...props }: ComponentProps<'aside'> & { main?: boolean }) {
  const As = main ? 'section' : 'aside';
  return <As className={cn(styles.slip, 'relative', className)} {...props} />;
}

/** The slip's title, with something at its end (Edit cart). */
export const SlipTitle = ({ id, children, end }: { id?: string; children: ReactNode; end?: ReactNode }) => (
  <div className="flex items-baseline justify-between gap-4">
    <h2 id={id} className="font-serif text-[25px] leading-tight font-[650] tracking-tight">
      {children}
    </h2>
    {end}
  </div>
);

/** One line of the sums: what, and how much. `quiet` for what isn't money yet; `total` for the last. */
export function SlipRow({
  label,
  children,
  look,
}: {
  label: ReactNode;
  children: ReactNode;
  look?: 'quiet' | 'saving' | 'total';
}) {
  return (
    <div
      className={cn(
        'flex justify-between gap-4 py-[5px]',
        look === 'quiet' && 'text-ink-3',
        look === 'total' && 'mt-2 border-t-[1.5px] border-ink pt-[13px] text-xl font-extrabold',
      )}
    >
      <dt className="min-w-min">{label}</dt>
      <dd
        className={cn(
          'text-right tabular-nums',
          look !== 'quiet' && look !== 'total' && 'font-[650]',
          look === 'saving' && 'text-brand-ink',
        )}
      >
        {children}
      </dd>
    </div>
  );
}

export interface SlipBook {
  slug: string;
  title: string;
  titleUr: string | null;
  coverPath: string | null;
  /** Its format, and how many. */
  detail: ReactNode;
  amount: string;
  /** Why it can't be ordered as it is. */
  problem?: string | null;
}

/** The books on the slip, each with its small cover. */
export function SlipBooks({ books }: { books: SlipBook[] }) {
  return (
    <ul className="mt-2.5 border-b border-rose pb-2.5">
      {books.map((b, i) => (
        <li key={i} className="grid grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-[13px] py-[7px]">
          <BookCover slug={b.slug} title={b.title} titleUr={b.titleUr} coverPath={b.coverPath} sizes="36px" bare />
          <span className="min-w-0 leading-snug">
            <span className="block leading-tight font-[650] break-words">{b.title}</span>
            <span className="text-[14.5px] text-ink-3">{b.detail}</span>
            {b.problem && <span className="block text-[14.5px] font-semibold text-bad">{b.problem}</span>}
          </span>
          <span className="font-[650] tabular-nums">{b.amount}</span>
        </li>
      ))}
    </ul>
  );
}
