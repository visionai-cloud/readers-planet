// The home page's bookcase: the category tree as books on a shelf. A department is a thick rose volume, followed by a
// book for each shelf in it; what those shelves hold (the third level) is what a book has inside. The spines are drawn
// (assets/art/bookcase/spines.webp, all of them side by side) and their names are live text on top.
import type { CategoryNode } from '@rp/shared/catalog';

export type Emblem = 'leaf' | 'flower' | 'planet' | 'star' | 'spark' | 'diamond' | 'dots';
/** In the order they stand in assets/art/bookcase/emblems.webp. */
export const EMBLEMS: Emblem[] = ['leaf', 'flower', 'planet', 'star', 'spark', 'diamond', 'dots'];

export interface CaseBook {
  path: string;
  name: string;
  nameUr: string | null;
  /** The department it stands in; its own name for a volume. */
  department: string;
  volume: boolean;
  /** How many books the category holds. */
  count: number;
  /** The names of the categories inside it. */
  inside: string[];
  emblem: Emblem;
  /** Which drawn spine: an index into FACES. */
  face: number;
  /** The size of its name on the spine, in pixels. */
  size: number;
  /** Degrees it leans to the left, on the book before it: 0 or negative. */
  lean: number;
  /** The Urdu name at the foot of the spine, when it fits there. */
  footUr: string | null;
}

/** One drawn spine: where it starts in the picture, its size, and what it leaves room for. In CSS pixels. */
export interface Face {
  x: number;
  width: number;
  height: number;
  /** How far below its top the emblem goes; null where the drawing has something else there. */
  emblemY: number | null;
  /** Has a panel at the foot for an Urdu name. */
  foot: boolean;
  volume: boolean;
}

/** assets/art/bookcase/spines.webp, spine by spine. Its size is in bookcase.module.css; lib/bookcase.test.ts checks both. */
export const FACES: Face[] = [
  { x: 0, width: 50, height: 252, emblemY: 42, foot: false, volume: false },
  { x: 58, width: 50, height: 286, emblemY: 33, foot: false, volume: false },
  { x: 116, width: 50, height: 244, emblemY: null, foot: false, volume: false },
  { x: 174, width: 50, height: 304, emblemY: 34, foot: false, volume: false },
  { x: 232, width: 50, height: 268, emblemY: 40, foot: false, volume: false },
  { x: 290, width: 56, height: 282, emblemY: 42, foot: false, volume: false },
  { x: 354, width: 56, height: 300, emblemY: 33, foot: false, volume: false },
  { x: 418, width: 56, height: 264, emblemY: null, foot: false, volume: false },
  { x: 482, width: 56, height: 310, emblemY: 34, foot: false, volume: false },
  { x: 546, width: 56, height: 290, emblemY: 40, foot: false, volume: false },
  { x: 610, width: 64, height: 296, emblemY: 42, foot: false, volume: false },
  { x: 682, width: 64, height: 312, emblemY: 33, foot: false, volume: false },
  { x: 754, width: 64, height: 284, emblemY: null, foot: false, volume: false },
  { x: 826, width: 64, height: 306, emblemY: 34, foot: false, volume: false },
  { x: 898, width: 64, height: 290, emblemY: 40, foot: false, volume: false },
  { x: 970, width: 50, height: 262, emblemY: 42, foot: true, volume: false },
  { x: 1028, width: 50, height: 292, emblemY: 33, foot: true, volume: false },
  { x: 1086, width: 56, height: 278, emblemY: 40, foot: true, volume: false },
  { x: 1150, width: 56, height: 304, emblemY: 42, foot: true, volume: false },
  { x: 1214, width: 64, height: 300, emblemY: 33, foot: true, volume: false },
  { x: 1286, width: 64, height: 288, emblemY: 40, foot: true, volume: false },
  { x: 1358, width: 78, height: 322, emblemY: 40, foot: false, volume: true },
  { x: 1444, width: 78, height: 322, emblemY: 40, foot: false, volume: true },
];

const DEPARTMENT_EMBLEMS: Record<string, Emblem> = {
  fiction: 'leaf',
  'urdu-books': 'flower',
  'non-fiction': 'planet',
  islamic: 'star',
  children: 'spark',
  'young-adult': 'spark',
  'exam-and-academic': 'diamond',
  'comics-and-graphic-novels': 'dots',
};

/** The same number for the same words, every time (FNV-1a): the shelf looks picked by hand but never reshuffles. */
function pick(words: string, choices: number): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < words.length; i++) h = Math.imul(h ^ words.charCodeAt(i), 0x01000193) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) % choices;
}

/** Lettering for a name, and the width of spine it needs: long names are smaller, on two lines. */
export function spineType(name: string): { size: number; width: number } {
  const n = name.length;
  if (n <= 13) return { size: 18, width: 50 };
  if (n <= 19) return { size: 16, width: 56 };
  if (n <= 24) return { size: 14.5, width: 56 };
  return { size: n <= 44 ? 13.5 : 12, width: 64 };
}

const VOLUME_SIZE = 21;
/** The longest Urdu name that fits across the foot of a spine. */
const FOOT_LETTERS = 8;
/** Names this long need a tall spine to stay on one or two lines. */
const LONG = 17;
const TALL = 282;
/** Only short books lean, and only on something clearly taller. */
const LEANS_UP_TO = 270;
const TALLER_BY = 12;

function chooseFace(path: string, name: string, foot: boolean, volume: boolean, previous: number | undefined): number {
  const { width } = spineType(name);
  const fits = FACES.flatMap((f, i) =>
    f.volume === volume && (volume || (f.width === width && f.foot === foot)) ? [i] : [],
  );
  const tall = name.length > LONG ? fits.filter((i) => FACES[i]!.height >= TALL) : [];
  const pool = (tall.length > 1 ? tall : fits).filter((i) => i !== previous);
  return pool[pick(path, pool.length)]!;
}

/** Every department and shelf with books in it, as the books on the home page's shelf, in the catalogue's order. */
export function bookcase(departments: CategoryNode[]): CaseBook[] {
  const books: CaseBook[] = [];
  for (const department of departments) {
    const root = department.path.split('/')[0]!;
    const emblem = DEPARTMENT_EMBLEMS[root] ?? EMBLEMS[pick(root, EMBLEMS.length)]!;
    for (const c of [department, ...department.children]) {
      const volume = c === department;
      const previous = books.at(-1);
      const footUr = !volume && c.nameUr && c.nameUr.length <= FOOT_LETTERS ? c.nameUr : null;
      const face = chooseFace(c.path, c.name, footUr !== null, volume, previous?.face);
      const { height } = FACES[face]!;
      const leans =
        !volume &&
        !previous!.lean &&
        height <= LEANS_UP_TO &&
        FACES[previous!.face]!.height >= height + TALLER_BY &&
        pick(`${c.path} leans`, 2) === 0;
      books.push({
        path: c.path,
        name: c.name,
        nameUr: c.nameUr,
        department: department.name,
        volume,
        count: c.workCount,
        inside: c.children.map((child) => child.name),
        emblem,
        face,
        size: volume ? VOLUME_SIZE : spineType(c.name).size,
        lean: leans ? -4 : 0,
        footUr,
      });
    }
  }
  return books;
}

/** How much smaller than usual a name is set on a cover, so its longest word fits the width and the rest the height. */
export function coverScale(name: string): number {
  const longest = Math.max(...name.split(/\s+/).map((w) => w.length));
  return Math.min(1, 13 / longest, name.length > 36 ? 0.8 : 1);
}

/** Which department is showing at `x`, given where each one's volume starts along the shelf. */
export const departmentAt = (starts: number[], x: number) =>
  Math.max(
    0,
    starts.findLastIndex((start) => start <= x),
  );
