// The library trolley on the cart page (components/store/checkout/trolley.tsx): which books stand on it, and where. In
// the drawing's own units: it is 640 wide.

const MIDDLE = 318;
/** From one book to the next; a book is 65 wide. */
const SLOT = 73;
const PER_SHELF = 6;
export const MOST_ON_TROLLEY = PER_SHELF * 2;

/** Where the `i`th of `n` books stands: the middle of its foot. The upper shelf fills first. */
export function trolleyPlace(i: number, n: number): { x: number; shelf: 'upper' | 'lower' } {
  const upper = i < PER_SHELF;
  const inRow = upper ? Math.min(PER_SHELF, n) : n - PER_SHELF;
  return { x: MIDDLE - ((inRow - 1) * SLOT) / 2 + (i % PER_SHELF) * SLOT, shelf: upper ? 'upper' : 'lower' };
}

export type OnTrolley<T> = T & { leaving: boolean };

/** What to draw now that the cart holds `books`: them, and those just taken out, which rise off it before they go. */
export function onTrolley<T extends { id: string }>(before: OnTrolley<T>[], books: T[]): OnTrolley<T>[] {
  const now = books.slice(0, MOST_ON_TROLLEY);
  const here = new Set(now.map((b) => b.id));
  return [
    ...now.map((b) => ({ ...b, leaving: false })),
    ...before.filter((b) => !here.has(b.id)).map((b) => ({ ...b, leaving: true })),
  ];
}
