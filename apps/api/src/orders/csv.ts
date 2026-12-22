/**
 * Rows as CSV for Excel: a byte order mark (so Urdu reads right), CRLF line ends, quotes only where a cell needs them.
 * Text a spreadsheet would run as a formula (starting with =, +, -, @, a tab or a return) gets a leading apostrophe, so
 * a customer's name can't become one. Numbers are written as they are; null is an empty cell.
 */
export function toCsv(rows: (string | number | null)[][]): string {
  const cell = (v: string | number | null) => {
    if (v == null) return '';
    if (typeof v === 'number') return String(v);
    const text = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return '﻿' + rows.map((r) => r.map(cell).join(',') + '\r\n').join('');
}
