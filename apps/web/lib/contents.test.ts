import type { CategoryNode, ListingCategory } from '@rp/shared/catalog';
import { describe, expect, it } from 'vitest';
import { contentsOf, lineEms, titleFit } from './contents';

const node = (
  path: string,
  name: string,
  workCount: number,
  children: CategoryNode[] = [],
  nameUr: string | null = null,
) => ({ path, name, nameUr, workCount, children }) as CategoryNode;

const fantasy = node('fiction/genre-fiction/fantasy', 'Fantasy', 5);
const crime = node('fiction/genre-fiction/crime', 'Crime and thriller', 4);
const genre = node('fiction/genre-fiction', 'Genre fiction', 9, [crime, fantasy]);
const classics = node('fiction/classics', 'Classics', 5);
const fiction = node('fiction', 'Fiction', 14, [genre, classics]);
const urdu = node('urdu-books', 'Urdu books', 9, [node('urdu-books/novels', 'Novels', 9, [], 'ناول')], 'اردو کتب');
const young = node('young-adult', 'Young adult', 1);
const tree = [fiction, urdu, young];

/** What the listing says about its own category: the trail to it and what is inside. */
const at = (...trail: CategoryNode[]): ListingCategory => {
  const here = trail.at(-1)!;
  return {
    path: here.path,
    name: here.name,
    nameUr: here.nameUr,
    breadcrumb: trail.map(({ path, name }) => ({ path, name })),
    children: here.children,
  };
};
const rows = (c: ReturnType<typeof contentsOf>) => c.rows.map((r) => [r.name, r.href, r.count]);

describe('contentsOf', () => {
  it('lists a department’s shelves with their books', () => {
    const contents = contentsOf(tree, at(fiction));
    expect(contents.title).toBe('Contents');
    expect(contents.count).toBe(14);
    expect(rows(contents)).toEqual([
      ['Genre fiction', '/categories/fiction/genre-fiction', 9],
      ['Classics', '/categories/fiction/classics', 5],
    ]);
  });

  it('keeps the Urdu names', () => {
    expect(contentsOf(tree, at(urdu)).rows[0]!.nameUr).toBe('ناول');
  });

  it('starts a shelf’s list with the way back up', () => {
    const contents = contentsOf(tree, at(fiction, genre));
    expect(rows(contents)).toEqual([
      ['All fiction', '/categories/fiction', 14],
      ['Crime and thriller', '/categories/fiction/genre-fiction/crime', 4],
      ['Fantasy', '/categories/fiction/genre-fiction/fantasy', 5],
    ]);
    expect(contents.rows.map((r) => r.kind)).toEqual(['up', undefined, undefined]);
  });

  it('shows a shelf with nothing inside among its neighbours, marked', () => {
    const contents = contentsOf(tree, at(fiction, genre, fantasy));
    expect(rows(contents)).toEqual([
      ['All genre fiction', '/categories/fiction/genre-fiction', 9],
      ['Crime and thriller', '/categories/fiction/genre-fiction/crime', 4],
      ['Fantasy', '/categories/fiction/genre-fiction/fantasy', 5],
    ]);
    expect(contents.rows.map((r) => r.kind)).toEqual(['up', undefined, 'here']);
  });

  it('offers the other departments from one with no shelves', () => {
    const contents = contentsOf(tree, at(young));
    expect(contents.title).toBe('Other shelves');
    expect(contents.rows.map((r) => r.name)).toEqual(['Fiction', 'Urdu books']);
  });

  it('lists every department on All books', () => {
    const contents = contentsOf(tree, null);
    expect(contents.title).toBe('Contents');
    expect(contents.count).toBeNull();
    expect(contents.rows.map((r) => r.name)).toEqual(['Fiction', 'Urdu books', 'Young adult']);
  });

  it('leaves out shelves without books', () => {
    const empty = node('fiction/drama', 'Drama', 0);
    expect(contentsOf(tree, { ...at(fiction), children: [...fiction.children, empty] }).rows).toHaveLength(2);
  });

  it('still leads somewhere when the category tree didn’t load', () => {
    expect(rows(contentsOf([], at(fiction)))).toEqual(rows(contentsOf(tree, at(fiction))));
    expect(rows(contentsOf([], at(fiction, genre, fantasy)))).toEqual([
      ['All genre fiction', '/categories/fiction/genre-fiction', null],
    ]);
    expect(rows(contentsOf([], at(young)))).toEqual([['All books', '/books', null]]);
    expect(contentsOf([], at(fiction)).count).toBeNull();
  });
});

describe('titleFit', () => {
  it('sets long words smaller, so the longest one fits its line', () => {
    expect(titleFit('Islamic')).toBeGreaterThan(titleFit('Autobiographies'));
    expect(titleFit('Psychology and philosophy')).toBeLessThan(titleFit('By age'));
  });

  it('sets many words smaller too, so they stay on three lines', () => {
    expect(titleFit('A to Z of the art of the pen in the city by the sea')).toBeLessThan(titleFit('A to Z'));
  });

  it('sets a word as wide as its letters are: a title of narrow ones may be larger', () => {
    expect(titleFit('illicit')).toBeGreaterThan(titleFit('mammoth'));
  });

  it('is a sensible size for any name', () => {
    for (const name of ['', 'X', 'W'.repeat(60), 'ناول']) {
      expect(titleFit(name)).toBeGreaterThan(1);
      expect(titleFit(name)).toBeLessThanOrEqual(100);
    }
  });
});

describe('lineEms', () => {
  it('measures a whole line, spaces included', () => {
    expect(lineEms('')).toBe(0);
    expect(lineEms('Moth Smoke')).toBeGreaterThan(lineEms('Moth') + lineEms('Smoke'));
    expect(lineEms('Illicit')).toBeLessThan(lineEms('Mammoth'));
  });
});
