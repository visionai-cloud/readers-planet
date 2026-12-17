import Image from 'next/image';
import { coverUrl, fallbackCover } from '@/lib/covers';
import { cn } from '@/lib/utils';

interface BookCoverProps {
  slug: string;
  title: string;
  titleUr: string | null;
  author?: string;
  coverPath: string | null;
  /** next/image `sizes`: the rendered width at each breakpoint. */
  sizes: string;
  /** Colour only, no text: for covers too small to read (search suggestions). */
  bare?: boolean;
  /** Load at once with high priority: the page's main image (Next 16 replaced `priority` with this pairing). */
  eager?: boolean;
  className?: string;
}

/**
 * A book's cover, or a typographic one in the book's own colours when there is no image. Decorative: the title is
 * always written next to it. Text scales with the cover's width (container queries), so one component serves cards
 * and the larger hero covers.
 */
export function BookCover({ slug, title, titleUr, author, coverPath, sizes, bare, eager, className }: BookCoverProps) {
  const shape = 'relative aspect-[2/3] w-full overflow-hidden rounded-[2px_4px_4px_2px]';
  // Baked in at build time (next.config.ts), so it always matches the image allow-list.
  const src = coverUrl(coverPath, process.env.COVERS_BASE_URL);
  if (src) {
    return (
      <div className={cn(shape, 'bg-soft', className)}>
        <Image
          src={src}
          alt=""
          fill
          sizes={sizes}
          className="object-cover"
          {...(eager ? { loading: 'eager' as const, fetchPriority: 'high' as const } : {})}
        />
      </div>
    );
  }

  const { bg, fg } = fallbackCover(slug);
  if (bare) return <div aria-hidden className={cn(shape, className)} style={{ backgroundColor: bg }} />;
  return (
    <div
      aria-hidden
      className={cn(
        shape,
        '@container flex flex-col justify-between gap-1.5 px-[8%] py-3 shadow-[inset_5px_0_0_color-mix(in_srgb,var(--color-ink)_22%,transparent)]',
        className,
      )}
      style={{ backgroundColor: bg, color: fg }}
    >
      {titleUr ? (
        <span lang="ur" dir="rtl" className="font-urdu text-[clamp(8px,12cqw,17px)] leading-[1.9] @[170px]:text-[26px]">
          {titleUr}
        </span>
      ) : (
        // Sized by the cover's width (cqw), so a 48 px cart thumbnail doesn't split words letter by letter; a word too long
        // for any line still breaks, with a hyphen where the browser can.
        <span className="font-serif text-[clamp(6px,10cqw,15px)] leading-[1.15] font-semibold break-words hyphens-auto @[170px]:text-2xl">
          {title}
        </span>
      )}
      {author && <span className="text-[clamp(6px,7cqw,10px)] leading-tight @[170px]:text-[13px]">{author}</span>}
    </div>
  );
}
