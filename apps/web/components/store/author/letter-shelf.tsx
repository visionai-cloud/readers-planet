import styles from './letter-shelf.module.css';

/**
 * The letters that have authors, as an encyclopaedia on an oak shelf: a volume each, which jumps to its place on the
 * page. Phones: seven volumes to a shelf.
 */
export function LetterShelf({ letters }: { letters: { letter: string; anchor: string }[] }) {
  return (
    <nav aria-label="Jump to letter">
      <ul className={styles.shelf}>
        {letters.map(({ letter, anchor }) => (
          <li key={letter}>
            <a href={`#${anchor}`}>
              <span className={styles.volume}>
                <span aria-hidden={letter === '#' || undefined}>{letter}</span>
                {letter === '#' && <span className="sr-only">Other</span>}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
