// The open book at the top of a category page: what its Contents page lists, and how large its title is set.
import type { CategoryNode, ListingCategory } from '@rp/shared/catalog';
import { allOf } from './categories';
import { categoryHref } from './routes';

export interface ContentsRow {
  name: string;
  nameUr: string | null;
  href: string;
  /** Null when the category tree, which has the numbers, didn't load. */
  count: number | null;
  /** `up`: back to everything around this shelf. `here`: the page being read. */
  kind?: 'up' | 'here';
}

export interface Contents {
  title: 'Contents' | 'Other shelves';
  rows: ContentsRow[];
  /** Every book in the category, whatever the filters; null when the tree didn't load. */
  count: number | null;
}

type Shelf = Pick<CategoryNode, 'path' | 'name' | 'nameUr' | 'workCount'>;

const row = (c: Shelf, here?: string): ContentsRow => ({
  name: c.name,
  nameUr: c.nameUr,
  href: categoryHref(c.path),
  count: c.workCount,
  ...(c.path === here ? { kind: 'here' as const } : {}),
});
const withBooks = (c: Shelf) => c.workCount > 0;

function find(nodes: CategoryNode[], path: string): CategoryNode | undefined {
  for (const n of nodes) {
    if (n.path === path) return n;
    if (path.startsWith(`${n.path}/`)) return find(n.children, path);
  }
}

/**
 * The Contents of a category (or of the whole store, for All books): the shelves inside it. A shelf starts with the
 * way back up; one with nothing inside is shown among its neighbours; a department with no shelves offers the others.
 */
export function contentsOf(departments: CategoryNode[], category: ListingCategory | null): Contents {
  if (!category) return { title: 'Contents', rows: departments.map((d) => row(d)), count: null };

  const { path } = category;
  const count = find(departments, path)?.workCount ?? null;
  const inside = category.children.filter(withBooks);
  const above = category.breadcrumb.at(-2);
  const parent = above && find(departments, above.path);
  const up: ContentsRow[] = above
    ? [
        {
          name: allOf(above.name),
          nameUr: null,
          href: categoryHref(above.path),
          count: parent?.workCount ?? null,
          kind: 'up',
        },
      ]
    : [];

  if (inside.length > 0) return { title: 'Contents', rows: [...up, ...inside.map((c) => row(c))], count };
  if (above) return { title: 'Contents', rows: [...up, ...(parent?.children ?? []).map((c) => row(c, path))], count };
  const others = departments.filter((d) => d.path !== path).map((d) => row(d));
  return {
    title: 'Other shelves',
    rows: others.length ? others : [{ name: 'All books', nameUr: null, href: '/books', count: null }],
    count,
  };
}

/** How wide Fraunces' letters are at the title's weight, in hundredths of an em (measured at 24 px,
 * rounded up: the font draws small letters wider than large ones). */
const LETTERS: [number, string][] = [
  [20, "'"],
  [28, '’'],
  [32, ',.'],
  [36, 'ijl'],
  [40, '()'],
  [44, 'ftI-'],
  [48, '1'],
  [52, 'rsz/'],
  [56, '7ceJ–'],
  [60, '35agovxy'],
  [64, '2689bdkpquFS'],
  [68, '4hnELZ'],
  [72, '0CPTY'],
  [76, 'ABVX'],
  [80, 'GNOQRU'],
  [84, 'DK'],
  [88, 'wH'],
  [96, 'M'],
  [100, 'm&'],
  [112, 'W'],
];
const WIDTH = new Map(LETTERS.flatMap(([w, letters]) => [...letters].map((l) => [l, w / 100])));
/** Letters set a little closer than the font has them (open-book.module.css, .title). */
const TRACKING = -0.022;
const SPACE = 0.24 + TRACKING;
/** A word's width in ems. */
const ems = (word: string) => [...word].reduce((w, l) => w + (WIDTH.get(l) ?? 0.6) + TRACKING, 0);

/** How many lines words this wide take in a column `room` wide. */
function lines(words: number[], room: number): number {
  let n = 1;
  let used = 0;
  for (const w of words) {
    if (used && used + SPACE + w > room) {
      n++;
      used = w;
    } else used += (used && SPACE) + w;
  }
  return n;
}

const MOST_LINES = 3;

/**
 * How large to set a title, in hundredths of its column's width (`cqi`): as large as lets its longest word fit one
 * line and all of it three. The page's styles cap it, so a short title isn't huge.
 */
export function titleFit(title: string): number {
  const words = title.split(/\s+/).filter(Boolean).map(ems);
  // A hair of air at the end of the line, for the rounding of letters to pixels.
  let room = Math.max(1, ...words) * 1.02;
  while (lines(words, room) > MOST_LINES) room *= 1.03;
  return Math.floor(1000 / room) / 10;
}

/** How wide a line of this text is, in ems: what lettering has to fit (the spine of the book on a book page). */
export const lineEms = (text: string) =>
  text
    .split(/\s+/)
    .filter(Boolean)
    .reduce((w, word, i) => w + (i && SPACE) + ems(word), 0);
