import { ChevronRightIcon } from 'lucide-react';
import Link from 'next/link';

/** The trail to this page, root first; the last item is the current page. */
export function Breadcrumbs({ trail }: { trail: { name: string; path: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-sm text-ink-3">
      <ol className="flex flex-wrap items-center gap-x-1.5">
        {trail.map((t, i) => (
          <li key={t.path} className="flex items-center gap-x-1.5">
            {i > 0 && <ChevronRightIcon aria-hidden className="size-3.5 shrink-0" />}
            {i < trail.length - 1 ? (
              <Link
                href={t.path}
                className="inline-flex min-h-11 items-center lg:min-h-8 hover:text-ink hover:underline"
              >
                {t.name}
              </Link>
            ) : (
              <span aria-current="page" className="inline-flex min-h-11 items-center lg:min-h-8">
                {t.name}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
