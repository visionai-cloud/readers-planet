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

/** The letters shown when an author has no photo: of their first and last names (Bano Qudsia: BQ). */
export function initialsOf(name: string): string {
  const letters = name
    .split(/\s+/)
    .filter((w) => /^\p{L}/u.test(w))
    .map((w) => w[0]!.toUpperCase());
  return (letters[0] ?? '') + (letters.length > 1 ? letters.at(-1) : '');
}

/** The letter an author is filed under: A–Z (É under E), or # for names that start otherwise. */
const letterOf = (name: string) => {
  const c = name.trim().normalize('NFD').charAt(0).toUpperCase();
  return /[A-Z]/.test(c) ? c : '#';
};

/** Authors in groups, A to Z then #, each in the order given, with the address of its place on the page. */
export function byLetter<T extends { name: string }>(authors: T[]): { letter: string; anchor: string; authors: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const a of authors) {
    const letter = letterOf(a.name);
    groups.set(letter, [...(groups.get(letter) ?? []), a]);
  }
  return [...groups]
    .sort(([a], [b]) => (a === '#' ? 1 : b === '#' ? -1 : a.localeCompare(b)))
    .map(([letter, list]) => ({ letter, anchor: `letter-${letter === '#' ? 'other' : letter}`, authors: list }));
}
