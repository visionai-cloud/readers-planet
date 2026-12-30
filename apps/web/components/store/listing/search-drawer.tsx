import type { FacetValue } from '@rp/shared/catalog';
import Link from 'next/link';
import { LinkPending } from '@/components/store/link-pending';
import { authorHref } from '@/lib/routes';
import styles from './search-drawer.module.css';
import { SearchWords } from './search-words';

/** Cards that stand in the drawer. */
const CARDS = 6;

/**
 * The top of the search results: a drawer of the library's card catalogue, pulled open. The words searched for are on
 * its label, and the authors found stand in it as cards, most books first, each leading to that author's own page.
 */
export function SearchDrawer({ q, authors }: { q: string; authors: FacetValue[] }) {
  return (
    <div className={styles.drawer}>
      <div className={styles.front}>
        <div className={styles.label}>
          <h1>
            <span className={styles.for}>Results for</span> <SearchWords q={q} />
          </h1>
        </div>
        <div aria-hidden className={styles.pull} />
      </div>
      <div className={styles.inside}>
        <div aria-hidden className={styles.blanks} />
        {authors.length > 0 && (
          <nav aria-label="Authors found" className={styles.cards}>
            <ul>
              {authors.slice(0, CARDS).map((a) => (
                <li key={a.value}>
                  <Link href={authorHref(a.value)} className={styles.card}>
                    <span className={styles.name}>{a.label ?? a.value}</span>{' '}
                    <span className={styles.found}>{a.count} found</span>
                    <LinkPending />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </div>
  );
}
