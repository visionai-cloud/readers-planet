import type { PrintSpec } from '@rp/shared/print';
import { describe, expect, it } from 'vitest';
import { bookDims, drawBook, drawPile, drawSheet, PAPER_COLOR, titleSize, type Mark } from './print-book';

const SPEC: PrintSpec = {
  pages: 200,
  size: 'A5',
  binding: 'paperback',
  interior: 'bw',
  paper: '80w',
  finish: 'matte',
  copies: 1,
};
const at = { x: 100, base: 300, k: 1 };
/** Where across the drawing its points are (a path is steps from each point to the next). */
const xs = (marks: Mark[]) =>
  marks.flatMap((m) => {
    let x = 0;
    return m.d
      .match(/-?\d+(\.\d+)?/g)!
      .filter((_, i) => i % 2 === 0)
      .map((step) => (x += Number(step)));
  });
const colors = (marks: Mark[]) => new Set(marks.map((m) => m.c));

describe('bookDims (the book’s real size, in millimetres)', () => {
  it('has the size chosen, as the calculator names it', () => {
    expect(bookDims(SPEC)).toMatchObject({ w: 148, h: 210 });
    expect(bookDims({ ...SPEC, size: '6x9' })).toMatchObject({ w: 152, h: 229 });
    expect(bookDims({ ...SPEC, size: 'B5' })).toMatchObject({ w: 176, h: 250 });
    expect(bookDims({ ...SPEC, size: 'A4' })).toMatchObject({ w: 210, h: 297 });
  });
  it('is thicker with more pages, and thinner on lighter paper', () => {
    expect(bookDims({ ...SPEC, pages: 400 }).t).toBeGreaterThan(bookDims(SPEC).t);
    expect(bookDims({ ...SPEC, paper: '70w' }).t).toBeLessThan(bookDims(SPEC).t);
  });
});

describe('drawBook', () => {
  const draw = (over: Partial<PrintSpec> = {}) => drawBook(bookDims({ ...SPEC, ...over }), { ...SPEC, ...over }, at);

  it('stands on its base with its cover where it says it is, for the words on it', () => {
    const { marks, cover, words } = draw();
    expect(cover).toEqual({ x: 100, y: 90, w: 148, h: 210 });
    // Inside the frame printed on it, on every binding.
    for (const box of [words, draw({ binding: 'spiral' }).words]) {
      expect(box.x).toBeGreaterThan(cover.x + 20);
      expect(box.x + box.w).toBeLessThan(cover.x + cover.w - 11);
      expect(box.y).toBeGreaterThan(cover.y + 11);
    }
    expect(Math.min(...xs(marks))).toBeGreaterThan(96);
    expect(Math.max(...xs(marks))).toBeGreaterThan(248);
  });
  it('shows the paper’s colour at its edge', () => {
    expect(colors(draw().marks)).toContain(PAPER_COLOR['80w']);
    expect(colors(draw({ paper: '80c' }).marks)).toContain(PAPER_COLOR['80c']);
    expect(PAPER_COLOR['80c']).not.toBe(PAPER_COLOR['80w']);
  });
  it('looks different for every binding and finish', () => {
    const all = [draw(), draw({ binding: 'hardcover' }), draw({ binding: 'spiral' }), draw({ finish: 'gloss' })];
    expect(new Set(all.map((b) => b.marks.map((m) => m.d).join())).size).toBe(4);
    // The coils go round the spine, outside the cover.
    expect(Math.min(...xs(all[2]!.marks))).toBeLessThan(96);
  });
  it('is drawn the same twice, so the page the server sends matches the browser’s', () => {
    expect(draw()).toEqual(draw());
  });
});

describe('titleSize (a title on a cover, as a share of the cover’s width)', () => {
  it('is large for short words, and small enough for the longest word to stay whole', () => {
    expect(titleSize('Your book')).toBe(0.135);
    expect(titleSize('My grandmother’s recipes')).toBeLessThan(0.11);
    expect(titleSize('Internationalisation')).toBeLessThan(titleSize('My grandmother’s recipes'));
    // Never too small to see: past this a word is cut instead.
    expect(titleSize('x'.repeat(200))).toBe(0.06);
    // Many words are smaller too, so more of them fit.
    expect(titleSize('A short history of the old book sellers of Anarkali')).toBeLessThan(0.135);
  });
});

describe('drawPile (the other copies, lying beside it)', () => {
  const pile = (copies: number, pages = 200) =>
    drawPile(bookDims({ ...SPEC, pages }), { ...SPEC, copies }, { ...at, room: 120 });
  it('has one book fewer than the copies, up to what there is room for', () => {
    expect(pile(1).count).toBe(0);
    expect(pile(1).marks).toEqual([]);
    expect(pile(3).count).toBe(2);
    expect(pile(1000).count).toBeLessThan(20);
    expect(pile(1000, 800).count).toBeLessThan(pile(1000, 100).count);
    expect(pile(1000, 800).count).toBeGreaterThanOrEqual(1);
  });
});

describe('drawSheet (one of the inside pages)', () => {
  it('has colour only when colour is chosen, on the paper chosen', () => {
    const sheet = (interior: PrintSpec['interior'], paper: PrintSpec['paper'] = '80w') =>
      colors(drawSheet(bookDims(SPEC), { interior, paper }, at));
    expect(sheet('std').size).toBeGreaterThan(sheet('bw').size);
    expect(sheet('prem').size).toBeGreaterThan(sheet('bw').size);
    expect(sheet('bw', '80c')).toContain(PAPER_COLOR['80c']);
  });
});
