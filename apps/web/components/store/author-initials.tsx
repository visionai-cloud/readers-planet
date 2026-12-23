import { fallbackCover } from '@/lib/covers';
import { cn } from '@/lib/utils';

/** An author's initials in a circle of their own colour (design: m-author.html, Product.dc.html), when no photo is stored. */
export function AuthorInitials({ name, slug, className }: { name: string; slug: string; className?: string }) {
  const { bg, fg } = fallbackCover(slug);
  const letters = name
    .split(/\s+/)
    .filter((w) => /^\p{L}/u.test(w))
    .map((w) => w[0]!.toUpperCase());
  return (
    <span
      aria-hidden
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-serif font-bold', className)}
      style={{ background: bg, color: fg }}
    >
      {(letters[0] ?? '') + (letters.length > 1 ? letters.at(-1) : '')}
    </span>
  );
}
