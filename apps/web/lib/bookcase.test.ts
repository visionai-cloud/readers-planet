import type { CategoryNode } from '@rp/shared/catalog';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bookcase, coverScale, departmentAt, FACES, spineType, type CaseBook } from './bookcase';

const node = (path: string, name: string, children: CategoryNode[] = [], nameUr: string | null = null, workCount = 3) =>
  ({ path, name, nameUr, workCount, children }) as CategoryNode;

const tree = [
  node('fiction', 'Fiction', [
    node('fiction/literary-fiction', 'Literary fiction', [
      node('fiction/literary-fiction/contemporary', 'Contemporary'),
      node('fiction/literary-fiction/prize-winners', 'Prize winners'),
      node('fiction/literary-fiction/translated', 'Translated fiction'),
      node('fiction/literary-fiction/short-stories', 'Short stories'),
    ]),
    node('fiction/classics', 'Classics'),
  ]),
  node(
    'urdu-books',
    'Urdu books',
    [node('urdu-books/novels', 'Novels', [], 'ناول'), node('urdu-books/travel', 'Travel', [], 'سیاحت اور سفرنامے')],
    'اردو کتب',
  ),
  node('young-adult', 'Young adult', [], null, 1),
];

const named = (books: CaseBook[], name: string) => books.find((b) => b.name === name)!;

describe('bookcase', () => {
  const books = bookcase(tree);

  it('stands each department’s volume before its shelves, in the catalogue’s order', () => {
    expect(books.map((b) => b.name)).toEqual([
      'Fiction',
      'Literary fiction',
      'Classics',
      'Urdu books',
      'Novels',
      'Travel',
      'Young adult',
    ]);
    expect(books.filter((b) => b.volume).map((b) => b.path)).toEqual(['fiction', 'urdu-books', 'young-adult']);
  });

  it('leaves the third level out of the shelf: it is what the book has inside', () => {
    expect(books.some((b) => b.name === 'Contemporary')).toBe(false);
    expect(named(books, 'Literary fiction').inside).toEqual([
      'Contemporary',
      'Prize winners',
      'Translated fiction',
      'Short stories',
    ]);
    expect(named(books, 'Fiction').inside).toEqual(['Literary fiction', 'Classics']);
    expect(named(books, 'Young adult').inside).toEqual([]);
  });

  it('says which department a shelf is in, and how many books it holds', () => {
    expect(named(books, 'Classics')).toMatchObject({ department: 'Fiction', count: 3, path: 'fiction/classics' });
    expect(named(books, 'Young adult').count).toBe(1);
  });

  it('gives a department’s books one emblem, and any new department one too', () => {
    expect(named(books, 'Classics').emblem).toBe(named(books, 'Fiction').emblem);
    expect(named(books, 'Fiction').emblem).toBe('leaf');
    expect(named(books, 'Urdu books').emblem).toBe('flower');
    const added = bookcase([node('gifts-and-stationery', 'Gifts and stationery')]);
    expect(added[0]!.emblem).toMatch(/^(leaf|flower|planet|star|spark|diamond|dots)$/);
    expect(bookcase([node('gifts-and-stationery', 'Gifts and stationery')])).toEqual(added);
  });

  it('puts a short Urdu name at the foot of a spine that has room for it; a long one stays off the spine', () => {
    const novels = named(books, 'Novels');
    expect(novels.footUr).toBe('ناول');
    expect(FACES[novels.face]!.foot).toBe(true);
    const travel = named(books, 'Travel');
    expect(travel.footUr).toBeNull();
    expect(FACES[travel.face]!.foot).toBe(false);
    // A volume has its Urdu name under its title, not at the foot.
    expect(named(books, 'Urdu books')).toMatchObject({ nameUr: 'اردو کتب', footUr: null });
  });

  it('draws volumes with volume spines and shelves with shelf spines', () => {
    for (const b of books) expect(FACES[b.face]!.volume).toBe(b.volume);
  });

  it('never stands two of the same spine side by side', () => {
    const many = bookcase([
      node(
        'x',
        'X',
        Array.from({ length: 40 }, (_, i) => node(`x/shelf-${i}`, `Shelf ${i}`)),
      ),
    ]);
    for (let i = 1; i < many.length; i++) expect(many[i]!.face).not.toBe(many[i - 1]!.face);
  });

  it('leans a book only on a taller neighbour in the same department, never two in a row', () => {
    const many = bookcase([
      node(
        'x',
        'X',
        Array.from({ length: 60 }, (_, i) => node(`x/s-${i}`, `Shelf ${i}`)),
      ),
      node('y', 'Y', [node('y/a', 'Y a')]),
    ]);
    const leaning = many.flatMap((b, i) => (b.lean ? [i] : []));
    expect(leaning.length).toBeGreaterThan(2);
    for (const i of leaning) {
      expect(many[i]!.volume).toBe(false);
      expect(many[i - 1]!.lean).toBe(0);
      expect(FACES[many[i - 1]!.face]!.height).toBeGreaterThan(FACES[many[i]!.face]!.height);
    }
  });

  it('is empty for an empty catalogue', () => {
    expect(bookcase([])).toEqual([]);
  });
});

describe('spineType', () => {
  it('makes short names larger than long ones', () => {
    const sizes = ['Poetry', 'Literary fiction', 'Business and investing', 'Politics and current affairs'].map(
      (n) => spineType(n).size,
    );
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
    expect(new Set(sizes).size).toBe(4);
  });

  it('gives long names a wide spine, and every name lettering that fits its spine', () => {
    expect(spineType('Poetry').width).toBe(50);
    expect(spineType('Politics and current affairs').width).toBe(64);
    // The longest name the admin accepts for a shelf still gets a readable size.
    expect(spineType('x'.repeat(80)).size).toBeGreaterThanOrEqual(12);
  });
});

describe('coverScale', () => {
  it('sets a long word smaller, so it stays on the cover', () => {
    expect(coverScale('Genre fiction')).toBe(1);
    expect(coverScale('Psychology and philosophy')).toBe(1);
    expect(coverScale('Autobiographies')).toBeLessThan(1);
    expect(coverScale('x'.repeat(30))).toBeLessThan(coverScale('Autobiographies'));
  });

  it('sets a name of many words smaller too', () => {
    expect(coverScale('Children’s Islamic stories and activity books')).toBeLessThan(1);
  });
});

describe('departmentAt', () => {
  const starts = [44, 520, 1210];
  it('is the last department that starts before this point of the shelf', () => {
    expect(departmentAt(starts, 0)).toBe(0);
    expect(departmentAt(starts, 519)).toBe(0);
    expect(departmentAt(starts, 520)).toBe(1);
    expect(departmentAt(starts, 9999)).toBe(2);
  });
});

describe('the drawn spines', () => {
  it('are where the code and the styles say they are in the picture', () => {
    const css = readFileSync(new URL('../components/store/home/bookcase.module.css', import.meta.url), 'utf8');
    const [, width, height] = css
      .match(/calc\((\d+)px \* var\(--kx\)\) calc\((\d+)px \* var\(--ky\)\) no-repeat/)!
      .map(Number);
    // A lossless WebP: 14 bits each for width and height, less one, after the signature byte. Drawn at twice its size.
    const webp = readFileSync(new URL('../assets/art/bookcase/spines.webp', import.meta.url));
    const at = webp.indexOf('VP8L') + 9;
    const bits = webp.readUInt32LE(at);
    expect([(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1]).toEqual([width! * 2, height! * 2]);

    const last = FACES.at(-1)!;
    expect(last.x + last.width + 8).toBe(width);
    FACES.slice(1).forEach((f, i) => expect(f.x).toBe(FACES[i]!.x + FACES[i]!.width + 8));
    for (const f of FACES) expect(f.height + 10).toBeLessThanOrEqual(height!);
  });
});
