import Image from 'next/image';
import { coverUrl } from '@/lib/covers';
import { cn } from '@/lib/utils';
import { AuthorInitials } from './author-initials';

/**
 * An author's photo in a circle (design: Author.dc.html), or their initials in their own colour when there is none.
 * Decorative: their name is always written beside it.
 */
export function AuthorAvatar({
  name,
  slug,
  photoPath,
  sizes,
  eager,
  className,
}: {
  name: string;
  slug: string;
  photoPath: string | null;
  /** next/image `sizes`: the rendered width at each breakpoint. */
  sizes: string;
  /** The page's main image: load it at once. */
  eager?: boolean;
  className?: string;
}) {
  // Baked in at build time (next.config.ts), like covers: the same bucket and image allow-list.
  const src = coverUrl(photoPath, process.env.COVERS_BASE_URL);
  if (!src) return <AuthorInitials name={name} slug={slug} className={className} />;
  return (
    <span aria-hidden className={cn('relative inline-block shrink-0 overflow-hidden rounded-full bg-soft', className)}>
      <Image
        src={src}
        alt=""
        fill
        sizes={sizes}
        className="object-cover"
        {...(eager ? { loading: 'eager' as const, fetchPriority: 'high' as const } : {})}
      />
    </span>
  );
}
