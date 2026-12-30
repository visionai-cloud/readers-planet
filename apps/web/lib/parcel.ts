// The parcel at checkout and on the order page (components/store/checkout/parcel.tsx): what stands in it, and how large
// its label is written. In the drawing's own units: it is 400 wide.

export interface ParcelLabel {
  name: string;
  line1: string;
  area: string;
  city: string;
  /** As it is shown: masked on the order page. */
  phone: string;
}

/** The label's writing space. */
const WIDE = 192;
const HIGH = 88;
const LARGEST = 15;
const SMALLEST = 9;
/** About how wide a letter of the text face is, in ems, and how far apart its lines are. */
const LETTER = 0.55;
export const LABEL_LEADING = 1.3;

/** The four things on a label, top to bottom: empty ones are still a line, to be filled in. */
export const labelLines = ({ name, line1, area, city, phone }: ParcelLabel) => [
  name,
  line1,
  [area, city].filter(Boolean).join(', '),
  phone,
];

/**
 * The largest letters at which the whole address fits the label, wrapping where it has to. One too long for the
 * smallest is `cut`: each part to two lines, which leaves room for the phone number.
 */
export function labelFit(label: ParcelLabel): { size: number; cut: boolean } {
  for (let size = LARGEST; size >= SMALLEST; size -= 0.5) {
    const perLine = Math.floor(WIDE / (size * LETTER));
    const lines = labelLines(label).reduce((n, text) => n + Math.max(1, wrapped(text, perLine)), 0);
    if (lines * size * LABEL_LEADING <= HIGH) return { size, cut: false };
  }
  return { size: SMALLEST, cut: true };
}

/** How many lines of at most `room` letters a text takes; a word longer than a line is broken. */
function wrapped(text: string, room: number): number {
  let lines = 0;
  let left = 0;
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (left >= word.length + 1) left -= word.length + 1;
    else {
      lines += Math.ceil(word.length / room);
      left = (room - (word.length % room)) % room;
    }
  }
  return lines;
}

/** At most this many of one book, and in all: enough to say what goes in. */
const COPIES = 2;
const MOST = 5;

/** The books standing in the open parcel, left to right: each with the middle of its foot. */
export function parcelBooks<T extends { quantity: number }>(lines: T[]): (T & { x: number })[] {
  const books = lines.flatMap((l) => Array<T>(Math.min(l.quantity, COPIES)).fill(l)).slice(0, MOST);
  const gap = Math.min(62, 268 / Math.max(1, books.length));
  return books.map((b, i) => ({ ...b, x: 200 - (gap * (books.length - 1)) / 2 + i * gap }));
}
