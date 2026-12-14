/** ISBNs are stored as ISBN-13 digits with no hyphens. */

function isbn13CheckDigit(first12: string): number {
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(first12[i]) * (i % 2 ? 3 : 1);
  return (10 - (sum % 10)) % 10;
}

function isValidIsbn10(isbn: string): boolean {
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const c = isbn[i]!;
    const value = c === 'X' ? (i === 9 ? 10 : NaN) : Number(c);
    sum += value * (10 - i);
  }
  return sum % 11 === 0;
}

/** Returns the ISBN-13 for a valid ISBN-10 or ISBN-13 (hyphens and spaces allowed), or null. */
export function normalizeIsbn(input: string): string | null {
  const s = input.replace(/[\s-]/g, '').toUpperCase();
  if (/^97[89]\d{10}$/.test(s)) return isbn13CheckDigit(s.slice(0, 12)) === Number(s[12]) ? s : null;
  if (/^\d{9}[\dX]$/.test(s) && isValidIsbn10(s)) {
    const first12 = '978' + s.slice(0, 9);
    return first12 + isbn13CheckDigit(first12);
  }
  return null;
}
