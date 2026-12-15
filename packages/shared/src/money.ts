/** Money is always an integer number of paisa (1 rupee = 100 paisa). Never use floats for amounts. */

const grouped = (n: bigint) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** Formats paisa for shoppers: `Rs 1,095`, or `Rs 1,095.50` when there are paisa. */
export function formatPKR(paisa: number): string {
  if (!Number.isSafeInteger(paisa)) throw new RangeError(`Amount must be whole paisa, got ${paisa}`);
  const abs = BigInt(Math.abs(paisa));
  const rupees = abs / 100n;
  const rest = abs % 100n;
  const text = 'Rs ' + grouped(rupees) + (rest ? '.' + rest.toString().padStart(2, '0') : '');
  return paisa < 0 ? '−' + text : text;
}

/**
 * Paisa as a plain rupee amount (`1500`, `1095.50`), for URLs and form fields; the inverse of parseRupeesToPaisa.
 * Integer arithmetic only.
 */
export function paisaToRupees(paisa: number): string {
  if (!Number.isSafeInteger(paisa) || paisa < 0) throw new RangeError(`Amount must be whole paisa, got ${paisa}`);
  const rest = paisa % 100;
  return String((paisa - rest) / 100) + (rest ? '.' + String(rest).padStart(2, '0') : '');
}

const RUPEES = /^(?:rs\.?\s*)?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/i;

/** Parses a rupee amount typed by a person (`1,095`, `Rs 1095.50`) into paisa. Returns null if it isn't one. */
export function parseRupeesToPaisa(input: string): number | null {
  const m = RUPEES.exec(input.trim());
  if (!m || !m[1]) return null;
  const paisa = BigInt(m[1].replaceAll(',', '')) * 100n + BigInt((m[2] ?? '').padEnd(2, '0'));
  return paisa <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(paisa) : null;
}
