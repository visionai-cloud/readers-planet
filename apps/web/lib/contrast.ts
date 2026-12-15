/** WCAG 2 contrast ratio between two hex colours (#rgb or #rrggbb), from 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const [la, lb] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (la + 0.05) / (lb + 0.05);
}

/** Validates #rgb or #rrggbb and returns its six hex digits. Throws TypeError for anything else. */
export function parseHex(hex: string): string {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex);
  if (!m?.[1]) throw new TypeError(`Not a hex colour: ${hex}`);
  return m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
}

function luminance(hex: string): number {
  const full = parseHex(hex);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(full.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
