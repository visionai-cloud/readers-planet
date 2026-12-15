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
