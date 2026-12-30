import Image, { type StaticImageData } from 'next/image';
import Link from 'next/link';
import { Fragment, type CSSProperties } from 'react';
import allBooks from '@/assets/art/category/books.webp';
import children from '@/assets/art/category/children.webp';
import comics from '@/assets/art/category/comics-and-graphic-novels.webp';
import exam from '@/assets/art/category/exam-and-academic.webp';
import fiction from '@/assets/art/category/fiction.webp';
import islamic from '@/assets/art/category/islamic.webp';
import nonFiction from '@/assets/art/category/non-fiction.webp';
import urduBooks from '@/assets/art/category/urdu-books.webp';
import youngAdult from '@/assets/art/category/young-adult.webp';
import { LinkPending } from '@/components/store/link-pending';
import { bookCount } from '@/lib/categories';
import { titleFit, type Contents } from '@/lib/contents';
import { cn } from '@/lib/utils';
import styles from './open-book.module.css';

/** A drawing for each department. One added later gets the pile of books, as All books does. */
const DRAWINGS: Record<string, StaticImageData> = {
  fiction,
  'urdu-books': urduBooks,
  'non-fiction': nonFiction,
  islamic,
  children,
  'young-adult': youngAdult,
  'exam-and-academic': exam,
  'comics-and-graphic-novels': comics,
};

/** Past this many, the Contents go in two columns, with the numbers' heading above them. */
const ONE_COLUMN = 5;
/** A title with a word so long ("Entrepreneurship") that phones give it some of the drawing's room. */
const LONG_WORD = 14;
const count = new Intl.NumberFormat('en');

/**
 * The top of a category page: an open book. Its title page has the name, how many books and the department's drawing;
 * the facing page is the Contents, a link to each shelf inside. On phones the title page alone, with the shelves as a
 * row of buttons under it.
 */
export function OpenBook({
  path,
  title,
  titleUr,
  books,
  contents,
  seeAllHref,
}: {
  /** The category's path; none for All books. */
  path?: string;
  title: string;
  titleUr?: string | null;
  /** How many books, filters aside; null when that isn't known. */
  books: number | null;
  contents: Contents;
  /** Phones: a last button, to every category. */
  seeAllHref?: string;
}) {
  const drawing = DRAWINGS[path?.split('/')[0] ?? ''] ?? allBooks;
  const wide = contents.rows.length > ONE_COLUMN;
  const fit = titleFit(title);
  return (
    <div className={styles.book}>
      <div className={cn(styles.titlePage, fit < LONG_WORD && styles.longWord)}>
        <div className={styles.words}>
          <h1 className={styles.title} style={{ '--fit': fit } as CSSProperties}>
            {/* Each word whole: "Non-fiction" isn't broken at its hyphen. */}
            {title.split(' ').map((word, i) => (
              <Fragment key={i}>
                {i > 0 && ' '}
                <span className={styles.word}>{word}</span>
              </Fragment>
            ))}
          </h1>
          {titleUr && (
            <span lang="ur" dir="rtl" className={styles.urdu}>
              {titleUr}
            </span>
          )}
          {books !== null && <p className={styles.count}>{bookCount(books)}</p>}
        </div>
        {/* Small flat drawings, already in their final format: resizing them would only blur their lines. */}
        <Image key={drawing.src} src={drawing} alt="" unoptimized loading="eager" className={styles.drawing} />
      </div>

      <nav aria-labelledby="contents-title" className={styles.contents}>
        <div className={styles.contentsTop}>
          <h2 id="contents-title">{contents.title}</h2>
          {wide && <span aria-hidden>Number of books</span>}
        </div>
        <ol className={cn(styles.list, wide && styles.wide)}>
          {contents.rows.map((r) => (
            <li key={r.href} className={cn(r.kind === 'up' && styles.up)}>
              <Link href={r.href} aria-current={r.kind === 'here' ? 'page' : undefined} className={styles.row}>
                <span className={styles.name}>
                  {r.name}
                  {r.nameUr && (
                    <span lang="ur" dir="rtl" className={styles.nameUrdu}>
                      {r.nameUr}
                    </span>
                  )}
                </span>
                {r.count !== null && (
                  <>
                    <span aria-hidden className={styles.dots} />
                    <span className={styles.number}>
                      {count.format(r.count)}
                      <span className={styles.unit}> {r.count === 1 ? 'book' : 'books'}</span>
                    </span>
                  </>
                )}
                <LinkPending />
              </Link>
            </li>
          ))}
          {seeAllHref && (
            <li className={styles.seeAll}>
              <Link href={seeAllHref} className={styles.row}>
                <span className={styles.name}>See all</span>
                <LinkPending />
              </Link>
            </li>
          )}
        </ol>
      </nav>
    </div>
  );
}
