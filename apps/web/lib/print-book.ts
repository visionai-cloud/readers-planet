import type { Paper, PrintSize, PrintSpec } from '@rp/shared/print';
import { inkFill, inkLine, type Pt } from './ink';

// The customer's book as they choose it, drawn to scale: its size, thickness, binding, paper and finish, the other
// copies beside it, and one of its inside pages. Shapes only, back to front; PrintedBook and the bench put them on the
// page. Its thickness is a picture's, not a promise: no number of it is shown.

/** A piece of the drawing: an SVG path and its colour. */
export interface Mark {
  d: string;
  c: string;
  /** See-through, for light on a glossy cover. */
  o?: number;
}
/** In millimetres. */
export interface BookDims {
  w: number;
  h: number;
  t: number;
}
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Where to draw: the left edge, the line it stands on, and how many units a millimetre is. */
interface Place {
  x: number;
  base: number;
  k: number;
}

const INK = '#7C414B';
const RED = '#CC2B3E';
const DEEP = '#AE1F31';
const ROSE = '#F3B3BA';
const WHITE = '#FFFFFF';
const EDGE = '#DCC5B8';

export const PAPER_COLOR: Record<Paper, string> = { '70w': '#FFFFFF', '80w': '#FFFDFB', '80c': '#F6E8CF' };
const SIZE_MM: Record<PrintSize, [number, number]> = {
  A5: [148, 210],
  '6x9': [152, 229],
  B5: [176, 250],
  A4: [210, 297],
};
/** A sheet's thickness, roughly. */
const SHEET_MM: Record<Paper, number> = { '70w': 0.088, '80w': 0.104, '80c': 0.104 };

export function bookDims({ size, pages, paper }: Pick<PrintSpec, 'size' | 'pages' | 'paper'>): BookDims {
  const [w, h] = SIZE_MM[size];
  return { w, h, t: (pages / 2) * SHEET_MM[paper] };
}

const box = (x: number, y: number, w: number, h: number): Pt[] => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
  [x, y],
];
/** A shape and its outline. */
const both = (points: Pt[], c: string, seed: number, w = 2.2, ink = INK): Mark[] => [
  { d: inkFill(points), c },
  { d: inkLine(points, { w, seed }), c: ink },
];

/** The book standing, its front to us, its pages' edges at the side and top. `words`: where its title goes. */
export function drawBook(
  dims: BookDims,
  { binding, paper, finish }: Pick<PrintSpec, 'binding' | 'paper' | 'finish'>,
  { x, base, k }: Place,
): { marks: Mark[]; cover: Box; words: Box } {
  const [w, h] = [dims.w * k, dims.h * k];
  const hard = binding === 'hardcover';
  // Hard boards are thicker, and stand out past the pages.
  const over = hard ? 3.6 * k : 0;
  const board = hard ? 4.4 * k : 1.4 * k;
  const depth = Math.max(4 * k, dims.t * k);
  const back = (d: number): Pt => [d * 0.86, -d * 0.44];
  const [bx, by] = back(depth + board);
  const [px, py] = back(depth);
  const top = base - h;
  const right = x + w;
  const pageRight = right - over;
  const pageTop = top + over;
  const page = PAPER_COLOR[paper];
  const marks: Mark[] = [
    { d: inkFill(box(x + 8 * k, base - 3 * k, w + depth + 12 * k, 8 * k)), c: 'rgb(150 90 80 / 0.16)' },
    // The back cover, seen past the pages.
    ...both(box(x + bx, top + by, w, h), DEEP, 11, 2),
    // The pages' edges: the side, then the top.
    ...both(
      [
        [pageRight, pageTop],
        [pageRight + px, pageTop + py],
        [pageRight + px, base - over + py],
        [pageRight, base - over],
        [pageRight, pageTop],
      ],
      page,
      13,
      2,
    ),
    ...both(
      [
        [x + 3 * k, pageTop],
        [x + 3 * k + px, pageTop + py],
        [pageRight + px, pageTop + py],
        [pageRight, pageTop],
        [x + 3 * k, pageTop],
      ],
      page,
      17,
      2,
    ),
  ];
  const lines = Math.min(6, Math.floor(depth / (4.5 * k)));
  for (let i = 1; i <= lines; i++) {
    const [lx, ly] = back((depth * i) / (lines + 1));
    marks.push({
      d: inkLine(
        [
          [pageRight + lx, pageTop + ly + 4],
          [pageRight + lx, base - over + ly - 5],
        ],
        { w: 1, seed: 19 + i, taper: [16, 24] },
      ),
      c: EDGE,
    });
  }
  if (hard) {
    const [tx, ty] = back(board);
    marks.push(
      ...both(
        [
          [right, top],
          [right + tx, top + ty],
          [right + tx, base + ty],
          [right, base],
          [right, top],
        ],
        DEEP,
        29,
        1.8,
      ),
      ...both(
        [
          [x, top],
          [x + tx, top + ty],
          [right + tx, top + ty],
          [right, top],
          [x, top],
        ],
        DEEP,
        31,
        1.8,
      ),
    );
  }
  marks.push(...both(box(x, top, w, h), RED, 37, 2.6));
  if (binding !== 'spiral') {
    marks.push({ d: inkFill(box(x + 1.4, top + 1.4, 10 * k, h - 2.8)), c: DEEP });
    // The groove a hard cover opens along; a soft one's crease.
    marks.push({
      d: inkLine(
        [
          [x + (hard ? 15 : 11) * k, top + 3],
          [x + (hard ? 15 : 11) * k, base - 3],
        ],
        { w: hard ? 2.4 : 1.2, seed: 41, taper: [6, 6] },
      ),
      c: hard ? INK : ROSE,
      ...(hard ? { o: 0.55 } : {}),
    });
  }
  const inset = { left: (binding === 'spiral' ? 20 : 22) * k, side: 11 * k };
  const frame = box(x + inset.left, top + inset.side, w - inset.left - inset.side, h - inset.side * 2);
  marks.push({ d: inkLine(frame, { w: 1.6, seed: 43 }), c: WHITE, o: 0.9 });
  if (finish === 'gloss') {
    // Light across it, from the window.
    for (const [from, wide, o] of [
      [0.5, 0.17, 0.3],
      [0.74, 0.06, 0.24],
    ] as const) {
      const a = x + w * from;
      const lean = Math.min(h * 0.62, w * from - 4);
      marks.push({
        d: inkFill([
          [a, top + 2],
          [a + w * wide, top + 2],
          [a + w * wide - lean, top + 2 + lean * 1.5],
          [a - lean, top + 2 + lean * 1.5],
        ]),
        c: WHITE,
        o,
      });
    }
  } else {
    // A little shade in the corner, no shine.
    for (let i = 0; i < 5; i++) {
      marks.push({
        d: inkLine(
          [
            [right - (24 + i * 8) * k, base - 15 * k],
            [right - 15 * k, base - (28 + i * 13) * k],
          ],
          { w: 1.2, seed: 47 + i, taper: [8, 12] },
        ),
        c: DEEP,
      });
    }
  }
  if (binding === 'spiral') marks.push(...coils(x, top, h, Math.max(5 * k, depth * 0.46), k));
  const inside = 6 * k;
  return {
    marks,
    cover: { x, y: top, w, h },
    words: {
      x: x + inset.left + inside,
      y: top + inset.side + inside,
      w: w - inset.left - inset.side - inside * 2,
      h: h - (inset.side + inside) * 2,
    },
  };
}

/** How large a title is on its cover, as a share of the cover's width: its longest word stays whole on a line. */
export function titleSize(title: string): number {
  const longest = Math.max(1, ...title.split(/\s+/).map((word) => word.length));
  return Math.max(0.06, Math.min(title.length > 34 ? 0.105 : 0.135, 1.22 / longest));
}

/** The wire: loops from the holes round the spine to the back. */
function coils(x: number, top: number, h: number, r: number, k: number): Mark[] {
  const n = Math.max(6, Math.round(h / (13 * k)));
  const gap = (h - 14 * k) / (n - 1);
  const marks: Mark[] = [];
  for (let i = 0; i < n; i++) {
    const y = top + 7 * k + gap * i;
    marks.push({ d: inkFill(ellipse(x + 8 * k, y, 2.2 * k, 2.2 * k, 0, 1)), c: '#5F2A34' });
    // From the hole, over the spine, to behind the back cover.
    marks.push({
      d: inkLine(ellipse(x + 8 * k - (r + 9 * k) / 2, y - 2.4 * k, (r + 9 * k) / 2 + 1.5 * k, 5 * k, 0.03, 0.66), {
        w: 2.2,
        seed: 61 + i,
        step: 4,
        wobble: 0.2,
        taper: [1, 3],
      }),
      c: INK,
    });
  }
  return marks;
}

/** Points round an ellipse, from one part of the way to another (0 to 1), the front half first. */
function ellipse(cx: number, cy: number, rx: number, ry: number, from: number, to: number): Pt[] {
  const n = 14;
  return Array.from({ length: n + 1 }, (_, i): Pt => {
    const a = 2 * Math.PI * (from + ((to - from) * i) / n);
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  });
}

const MOST_IN_PILE = 14;

/** The other copies, lying in a pile with their feet to us, as many as fit under `room`. */
export function drawPile(
  dims: BookDims,
  { binding, paper, copies }: Pick<PrintSpec, 'binding' | 'paper' | 'copies'>,
  { x, base, k, room }: Place & { room: number },
): { marks: Mark[]; count: number; top: number } {
  const w = dims.w * k;
  const board = (binding === 'hardcover' ? 3.6 : 1.8) * k;
  const t = Math.max(5 * k, dims.t * k) + board * 2;
  const count = Math.min(copies - 1, MOST_IN_PILE, Math.max(1, Math.floor(room / t)));
  const marks: Mark[] = [];
  for (let i = 0; i < count; i++) {
    const shift = [0, 5, -3, 3, -5, 2, -2][i % 7]! * k;
    const y = base - t * (i + 1);
    const over = binding === 'hardcover' ? 3 * k : 0;
    marks.push(
      ...both(box(x + shift, y, w, t), RED, 71 + i, 1.9),
      ...both(box(x + shift + 7 * k, y + board, w - 7 * k - over, t - board * 2), PAPER_COLOR[paper], 91 + i, 1.4),
    );
    if (t > 12 * k) {
      marks.push({
        d: inkLine(
          [
            [x + shift + 14 * k, y + t / 2],
            [x + shift + w - 12 * k, y + t / 2],
          ],
          { w: 1, seed: 111 + i, taper: [14, 20] },
        ),
        c: EDGE,
      });
    }
    if (binding === 'spiral') {
      marks.push({
        d: inkLine(ellipse(x + shift + 2 * k, y + t / 2, 5 * k, t * 0.62, 0, 1), { w: 1.9, seed: 131 + i, step: 4 }),
        c: INK,
      });
    }
  }
  return { marks, count, top: base - t * count };
}

const WORDS = '#8C93B8';

/** One of the inside pages: words, and a drawing, a chart or a photo as the inside chosen is good for. */
export function drawSheet(
  dims: BookDims,
  { interior, paper }: Pick<PrintSpec, 'interior' | 'paper'>,
  { x, base, k }: Place,
): Mark[] {
  const [w, h] = [dims.w * k, dims.h * k];
  // Leaning a little to the left.
  const lean = (px: number, py: number): Pt => [x + px + (h - py) * -0.05, base - h + py + px * -0.045];
  const quad = (px: number, py: number, qw: number, qh: number): Pt[] => [
    lean(px, py),
    lean(px + qw, py),
    lean(px + qw, py + qh),
    lean(px, py + qh),
    lean(px, py),
  ];
  const m = w * 0.13;
  const inner = w - m * 2;
  const grey = interior === 'bw';
  const words = grey ? '#6E6A74' : WORDS;
  const line = (row: number, y: number, share: number): Mark => ({
    d: inkLine([lean(m, y), lean(m + inner * share, y)], { w: 1.9, seed: 151 + row, taper: [5, 9] }),
    c: words,
  });
  const marks: Mark[] = [...both(quad(0, 0, w, h), PAPER_COLOR[paper], 149, 2.2)];
  const [py, ph] = [h * 0.33, h * 0.32];
  [0.13, 0.19, 0.25].forEach((y, i) => marks.push(line(i, h * y, [1, 0.94, 0.7][i]!)));
  [0.73, 0.79, 0.85].forEach((y, i) => marks.push(line(i + 3, h * y, [1, 0.9, 0.5][i]!)));

  if (interior === 'bw') {
    // A line drawing: hills and a sun, ink only.
    marks.push({ d: inkLine(quad(m, py, inner, ph), { w: 1.5, seed: 163 }), c: words });
    marks.push({
      d: inkLine(
        [
          lean(m + 2, py + ph * 0.86),
          lean(m + inner * 0.32, py + ph * 0.34),
          lean(m + inner * 0.52, py + ph * 0.7),
          lean(m + inner * 0.72, py + ph * 0.42),
          lean(m + inner - 2, py + ph * 0.82),
        ],
        { w: 1.7, seed: 167 },
      ),
      c: words,
    });
    const [sx, sy] = lean(m + inner * 0.76, py + ph * 0.2);
    marks.push({ d: inkLine(ellipse(sx, sy, w * 0.045, w * 0.045, 0, 1), { w: 1.6, seed: 173, step: 4 }), c: words });
  } else if (interior === 'std') {
    // A bar chart.
    const bars: [number, string][] = [
      [0.42, '#8FB8DE'],
      [0.68, ROSE],
      [0.55, '#9CCFB4'],
      [0.88, RED],
    ];
    bars.forEach(([tall, c], i) => {
      marks.push(
        ...both(quad(m + inner * (0.08 + i * 0.23), py + ph * (1 - tall), inner * 0.15, ph * tall), c, 179 + i, 1.4),
      );
    });
    marks.push({ d: inkLine([lean(m, py + ph), lean(m + inner, py + ph)], { w: 1.8, seed: 191 }), c: INK });
  } else {
    // A photo: sky, sun and hills.
    marks.push({ d: inkFill(quad(m, py, inner, ph)), c: '#BFDDF0' });
    const [sx, sy] = lean(m + inner * 0.74, py + ph * 0.27);
    marks.push({ d: inkFill(ellipse(sx, sy, w * 0.06, w * 0.06, 0, 1)), c: '#F4C95D' });
    const hill = (c: string, ...pts: [number, number][]) =>
      marks.push({
        d: inkFill(
          [[0, 1] as [number, number], ...pts, [1, 1] as [number, number]].map(([a, b]) =>
            lean(m + inner * a, py + ph * b),
          ),
        ),
        c,
      });
    hill('#8CC0A2', [0, 0.62], [0.3, 0.32], [0.55, 0.62], [0.78, 0.42], [1, 0.66]);
    hill('#4F9271', [0, 0.84], [0.24, 0.66], [0.5, 0.86], [0.8, 0.68], [1, 0.8]);
    marks.push({ d: inkLine(quad(m, py, inner, ph), { w: 1.6, seed: 193 }), c: INK });
  }
  return marks;
}
