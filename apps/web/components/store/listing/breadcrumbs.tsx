import Link from 'next/link';
import { cn } from '@/lib/utils';

type Crumb = { name: string; path: string };

function Trail({ trail, current, className }: { trail: Crumb[]; current: boolean; className?: string }) {
  return (
    <ol
      className={cn(
        // Phones: one line that slides sideways when it is long.
        'flex items-center gap-x-2.5 max-lg:-mx-1.5 max-lg:overflow-x-auto max-lg:px-1.5 max-lg:whitespace-nowrap max-lg:[scrollbar-width:none] lg:flex-wrap',
        className,
      )}
    >
      {trail.map((t, i) => (
        <li key={t.path} className="flex items-center gap-x-2.5">
          {i > 0 && (
            <span aria-hidden className="text-rose-line">
              /
            </span>
          )}
          {current && i === trail.length - 1 ? (
            <span aria-current="page" className="inline-flex min-h-11 items-center lg:min-h-8">
              {t.name}
            </span>
          ) : (
            <Link
              href={t.path}
              className="inline-flex min-h-11 items-center text-ink underline underline-offset-4 hover:decoration-2 lg:min-h-8"
            >
              {t.name}
            </Link>
          )}
        </li>
      ))}
    </ol>
  );
}

/**
 * The trail to this page, root first; the last item is the current page. `phoneTrail`: a shorter trail for phones,
 * all links (a book page's phone trail is just its categories: the back bar already names the book). On desktop the
 * header's search sits at the right of the same line (header-search.tsx), so a long trail wraps before it.
 */
export function Breadcrumbs({ trail, phoneTrail }: { trail: Crumb[]; phoneTrail?: Crumb[] }) {
  if (phoneTrail && phoneTrail.length === 0) {
    return (
      <nav aria-label="Breadcrumb" className="hidden text-[15px] text-ink-3 lg:block lg:pr-[400px]">
        <Trail trail={trail} current />
      </nav>
    );
  }
  return (
    <nav aria-label="Breadcrumb" className="text-[15px] text-ink-3 lg:pr-[400px]">
      {phoneTrail ? (
        <>
          <Trail trail={phoneTrail} current={false} className="lg:hidden" />
          <Trail trail={trail} current className="hidden lg:flex" />
        </>
      ) : (
        <Trail trail={trail} current />
      )}
    </nav>
  );
}
