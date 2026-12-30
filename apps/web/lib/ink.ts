// The store's drawing pen, for pictures that change as the shopper chooses (the print page's book). The other drawings
// are images made with the same pen. A line swells and tapers like a nib and wobbles a little, like a hand; the same
// seed always draws the same line, so the server's drawing and the browser's agree.

export type Pt = readonly [number, number];

const round = (n: number) => Math.round(n * 10) / 10 || 0;
const length = (a: Pt, b: Pt) => Math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2);
/** As short as SVG allows (steps from point to point): a page can hold hundreds of these. */
const path = (points: Pt[]) => {
  let [px, py] = [0, 0];
  const steps = points.map(([x, y], i) => {
    const [dx, dy] = [round(round(x) - px), round(round(y) - py)];
    [px, py] = [round(x), round(y)];
    return `${i === 0 ? 'M' : ''}${dx}${dy < 0 ? '' : ' '}${dy}`;
  });
  return `${steps[0]}l${steps.slice(1).join(' ')}z`;
};

/** 64 numbers from -1 to 1 in an order set by the seed, read smoothly at any place. */
function noise(next: () => number): (x: number) => number {
  const values = Array.from({ length: 64 }, () => next() * 2 - 1);
  return (x) => {
    const i = Math.floor(x);
    const f = x - i;
    const u = f * f * (3 - 2 * f);
    return values[i & 63]! * (1 - u) + values[(i + 1) & 63]! * u;
  };
}

/** The line's own points, with more between them on long sides, evenly spaced. */
export function sample(points: readonly Pt[], step = 30): Pt[] {
  const out: Pt[] = points.length ? [points[0]!] : [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const n = Math.max(1, Math.ceil(length(a, b) / step));
    for (let k = 1; k <= n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return out;
}

/** A drawn line through these points, as an SVG path to fill with its colour. */
export function inkLine(
  points: readonly Pt[],
  {
    w,
    seed,
    wobble = 0.5,
    taper = [2, 3],
    step,
  }: { w: number; seed: number; wobble?: number; taper?: readonly [number, number]; step?: number },
): string {
  const line = sample(points, step);
  const at = [0];
  for (let i = 1; i < line.length; i++) at.push(at[i - 1]! + length(line[i - 1]!, line[i]!));
  const total = at.at(-1) ?? 0;
  if (total === 0) return '';
  // A point where each end stops thinning, however far off the next one is.
  const between = (i: number, d: number): Pt => {
    const u = (d - at[i - 1]!) / (at[i]! - at[i - 1]!);
    const [a, b] = [line[i - 1]!, line[i]!];
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  };
  for (const d of [taper[0], total - taper[1]]) {
    const i = at.findIndex((v) => v >= d);
    if (d <= 0 || d >= total || i < 1 || at[i] === d) continue;
    line.splice(i, 0, between(i, d));
    at.splice(i, 0, d);
  }
  let state = seed;
  const next = () => (state = (state * 16_807) % 2_147_483_647) / 2_147_483_647;
  next();
  const [nx, ny, np] = [noise(next), noise(next), noise(next)];
  const off = next() * 50;
  const hand = line.map(([x, y], i): Pt => [x + nx(off + at[i]! / 34) * wobble, y + ny(off + at[i]! / 34) * wobble]);
  const left: Pt[] = [];
  const right: Pt[] = [];
  hand.forEach(([x, y], i) => {
    const a = hand[Math.max(0, i - 1)]!;
    const b = hand[Math.min(hand.length - 1, i + 1)]!;
    const l = length(a, b) || 1;
    const [dx, dy] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const thin = Math.min(1, 0.22 + 0.78 * Math.min(at[i]! / taper[0], (total - at[i]!) / taper[1]));
    const h = (w / 2) * thin * (1 + 0.3 * np(off + at[i]! / 46));
    left.push([x - dy * h, y + dx * h]);
    right.push([x + dy * h, y - dx * h]);
  });
  return path([...left, ...right.reverse()]);
}

/** A flat shape. */
export const inkFill = (points: readonly Pt[]): string => path([...points]);
