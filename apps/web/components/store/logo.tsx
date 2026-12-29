import Link from 'next/link';
import { cn } from '@/lib/utils';

/** The planet mark, for the store's logo and the admin's pages. Decorative: the name is always beside it. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={cn('shrink-0', className)} aria-hidden>
      <circle cx="18" cy="18" r="11" className="fill-brand" />
      <ellipse
        cx="18"
        cy="18"
        rx="17"
        ry="6"
        className="fill-none stroke-(--logo-ring)"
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
        'flex min-h-11 min-w-0 items-center gap-2 font-serif text-[19px] font-[650] tracking-tight lg:gap-2.5 lg:text-2xl',
        className,
      )}
    >
      <LogoMark className="size-[34px] lg:size-[38px]" />
      <span translate="no" className="truncate">
        Readers Planet
      </span>
    </Link>
  );
}
