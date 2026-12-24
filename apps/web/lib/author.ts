import { languageName } from './edition';

const count = new Intl.NumberFormat('en');

/** `Urdu`, `Urdu and English`, `Urdu, English and Arabic`. */
function andList(items: string[]): string {
  return items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

/**
 * The line under an author's name (design: Author.dc.html): who they are, if staff wrote it, how many of their books
 * the store has, and the languages those come in, the most common first.
 */
export function authorLine({
  tagline,
  workCount,
  languages,
}: {
  tagline: string | null;
  workCount: number;
  languages: string[];
}): string {
  return [
    tagline,
    `${count.format(workCount)} ${workCount === 1 ? 'book' : 'books'}`,
    languages.length ? `in ${andList(languages.map(languageName))}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}
