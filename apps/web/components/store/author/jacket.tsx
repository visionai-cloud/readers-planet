import type { CSSProperties, ReactNode } from 'react';
import { ReadMore } from '@/components/store/book/read-more';
import { LogoMark } from '@/components/store/logo';
import { cn } from '@/lib/utils';
import { AuthorPrint } from './author-photo';
import styles from './jacket.module.css';

/**
 * A book's dust jacket laid flat, for an author: their photograph on its flap, and beside it who they are and "About
 * the author", as on the books themselves. Desktop shows its spine and a piece of its front too; phones, the flap.
 * Without a photo or a text it is a smaller jacket with their initials.
 */
export function AuthorJacket({
  name,
  nameUr,
  photoPath,
  line,
  bio,
  children,
}: {
  name: string;
  nameUr: string | null;
  photoPath: string | null;
  /** Under the name: who they are, their books, the languages. */
  line: string;
  bio: string | null;
  /** The buttons. */
  children: ReactNode;
}) {
  return (
    <div className={cn(styles.jacket, !photoPath && !bio && styles.plain)}>
      <div className={styles.flap}>
        <AuthorPrint
          mounted
          eager
          name={name}
          photoPath={photoPath}
          sizes="(min-width: 1024px) 270px, (min-width: 640px) 182px, 92px"
          className={styles.photo}
        />
      </div>
      <div className={styles.back}>
        <div className={styles.who}>
          <h1>{name}</h1>
          {nameUr && (
            <p lang="ur" dir="rtl" className={styles.urdu}>
              {nameUr}
            </p>
          )}
          <p className={styles.line}>{line}</p>
        </div>
        {bio && (
          <section aria-labelledby="about-author" className={styles.about}>
            <h2 id="about-author">About the author</h2>
            <ReadMore lines={4}>
              {bio.split(/\n{2,}/).map((para, i) => (
                <p key={i} className="text-pretty whitespace-pre-line">
                  {para}
                </p>
              ))}
            </ReadMore>
          </section>
        )}
        <div className={styles.actions}>{children}</div>
      </div>
      {/* The name again, and the shop's mark: a picture. */}
      <div aria-hidden className={styles.spine} style={{ '--letters': name.length } as CSSProperties}>
        <span translate="no">{name}</span>
        <LogoMark className={styles.mark} />
      </div>
      <div aria-hidden className={styles.front} />
    </div>
  );
}
