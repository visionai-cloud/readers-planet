import { initialsOf } from '@/lib/author';
import { fallbackCover } from '@/lib/covers';
import { cn } from '@/lib/utils';

/** An author's initials in a circle of their own colour (design: m-author.html, Product.dc.html), when no photo is stored. */
export function AuthorInitials({ name, slug, className }: { name: string; slug: string; className?: string }) {
  const { bg, fg } = fallbackCover(slug);
  return (
    <span
      aria-hidden
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-serif font-bold', className)}
      style={{ background: bg, color: fg }}
    >
      {initialsOf(name)}
    </span>
  );
}
