/** The list with one item moved a place earlier (-1) or later (1); null when it is already at that end. */
export function moved<T>(items: readonly T[], at: number, by: -1 | 1): T[] | null {
  const to = at + by;
  if (to < 0 || to >= items.length) return null;
  const next = [...items];
  [next[at], next[to]] = [next[to]!, next[at]!];
  return next;
}
