import { isSearchText } from '@rp/shared';
import type { SearchSuggestions } from '@rp/shared/catalog';
import { authorHref, bookHref, searchHref } from './routes';

/** Whether to ask for suggestions: the API's rule for search text. */
export const canSuggest = isSearchText;

/** The suggestions endpoint, on this site (Caddy, or Next in development, passes /api to the API). */
export const suggestUrl = (raw: string) => `/api/v1/search/suggest?${new URLSearchParams({ q: raw.trim() })}`;

export type SuggestOption =
  | { id: string; kind: 'book'; href: string; work: SearchSuggestions['works'][number] }
  | { id: string; kind: 'author'; href: string; author: SearchSuggestions['authors'][number] }
  | { id: string; kind: 'all'; href: string; query: string };

/** The options under the search box, in order: books, authors, then the full search. Ids are for aria-activedescendant. */
export function suggestOptions(query: string, data: SearchSuggestions): SuggestOption[] {
  const q = query.trim();
  return [
    ...data.works.map((work) => ({
      id: `suggest-book-${work.slug}`,
      kind: 'book' as const,
      href: bookHref(work.slug),
      work,
    })),
    ...data.authors.map((author) => ({
      id: `suggest-author-${author.slug}`,
      kind: 'author' as const,
      href: authorHref(author.slug),
      author,
    })),
    { id: 'suggest-all', kind: 'all' as const, href: searchHref(q), query: q },
  ];
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A title in pieces, the parts matching any word typed marked (shown bold in the suggestions), whatever the case. */
export function highlight(text: string, query: string): { text: string; match: boolean }[] {
  const words = [...new Set(query.trim().split(/\s+/).filter(Boolean))].sort((a, b) => b.length - a.length);
  if (!words.length) return [{ text, match: false }];
  const pieces: { text: string; match: boolean }[] = [];
  const pattern = new RegExp(`(${words.map(escapeRegExp).join('|')})`, 'gi');
  let at = 0;
  for (const m of text.matchAll(pattern)) {
    if (m.index > at) pieces.push({ text: text.slice(at, m.index), match: false });
    pieces.push({ text: m[0], match: true });
    at = m.index + m[0].length;
  }
  if (at < text.length) pieces.push({ text: text.slice(at), match: false });
  return pieces;
}

/**
 * Shorter searches to try when one finds nothing (design: NoResults.dc.html, "Here are the closest matches from shorter
 * searches"): its first words and its last words, longest first, each one the API would take. None for one word.
 */
export function shorterSearches(q: string): string[] {
  const words = q.trim().split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (let n = words.length - 1; n >= 1; n--) {
    for (const part of [words.slice(0, n), words.slice(words.length - n)]) {
      const text = part.join(' ');
      if (isSearchText(text) && !out.includes(text)) out.push(text);
    }
  }
  return out;
}

/** How many shorter searches a page that found nothing shows, and the most it asks for. */
const CLOSEST = 2;
const MOST_TRIES = 4;

/**
 * The closest matches for a search that found nothing: shorter searches (shorterSearches), asked two at a time, longest
 * first, stopping once two have books (at most four asked). `search` gives a search's books, or null when it failed.
 */
export async function closestMatches<T>(
  q: string,
  search: (q: string) => Promise<{ total: number | null; items: T[] } | null>,
): Promise<{ q: string; total: number; items: T[] }[]> {
  const tries = shorterSearches(q).slice(0, MOST_TRIES);
  const closest: { q: string; total: number; items: T[] }[] = [];
  for (let i = 0; i < tries.length && closest.length < CLOSEST; i += CLOSEST) {
    const pair = tries.slice(i, i + CLOSEST);
    const found = await Promise.all(pair.map(search));
    pair.forEach((text, j) => {
      const total = found[j]?.total ?? 0;
      if (total > 0 && closest.length < CLOSEST) closest.push({ q: text, total, items: found[j]!.items });
    });
  }
  return closest;
}
