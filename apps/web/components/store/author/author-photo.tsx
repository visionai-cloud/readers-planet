import Image from 'next/image';
import { initialsOf } from '@/lib/author';
import { coverUrl } from '@/lib/covers';
import { cn } from '@/lib/utils';
import styles from './author-photo.module.css';

interface PhotoProps {
  name: string;
  photoPath: string | null;
  /** next/image `sizes`: the rendered width at each breakpoint. */
  sizes: string;
  /** The page's main image: load it at once. */
  eager?: boolean;
  className?: string;
}

/** The photo itself, filling its box, or the author's initials when staff haven't added one. */
function Face({ name, photoPath, sizes, eager }: Omit<PhotoProps, 'className'>) {
  // Baked in at build time (next.config.ts), like covers: the same bucket and image allow-list.
  const src = coverUrl(photoPath, process.env.COVERS_BASE_URL);
  if (!src) return initialsOf(name);
  return (
    <Image
      src={src}
      alt=""
      fill
      sizes={sizes}
      // Cropped from the foot, not the head.
      className="object-cover object-[50%_22%]"
      {...(eager ? { loading: 'eager' as const, fetchPriority: 'high' as const } : {})}
    />
  );
}

/**
 * An author's photograph as a print with a white border; `mounted` on the page with four photo corners. Decorative:
 * their name is always written beside it.
 */
export function AuthorPrint({ mounted = false, className, ...photo }: PhotoProps & { mounted?: boolean }) {
  return (
    <span aria-hidden className={cn(styles.print, className)}>
      <span className={styles.picture}>
        <Face {...photo} />
      </span>
      {mounted && [0, 1, 2, 3].map((n) => <span key={n} className={styles.corner} />)}
    </span>
  );
}

/** The same in a small circle, for a list. */
export function AuthorFace({ className, ...photo }: PhotoProps) {
  return (
    <span aria-hidden className={cn(styles.face, className)}>
      <Face {...photo} />
    </span>
  );
}
