import Link from 'next/link';
import { cn } from '@/lib/utils';

/** The planet mark, for the store's logo and the admin's pages. Decorative: the name is always beside it. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={cn('shrink-0', className)} aria-hidden>
      <circle cx="18" cy="18" r="11" className="fill-marigold" />
      <ellipse
        cx="18"
        cy="18"
        rx="17"
        ry="6"
        className="fill-none stroke-ink"
        strokeWidth="2.2"
        transform="rotate(-20 18 18)"
      />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      className={cn(
        'flex min-h-12 min-w-0 items-center gap-2 font-serif text-xl font-bold tracking-tight lg:gap-2.5 lg:text-[25px]',
        className,
      )}
    >
      <LogoMark className="size-[30px] lg:size-9" />
      <span translate="no" className="truncate">
        Readers Planet
      </span>
    </Link>
  );
}
