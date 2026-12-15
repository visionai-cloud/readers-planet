import { parseHex } from './contrast';

/**
 * The value of `--color-<name>` in a stylesheet. Comments are ignored. The token must be declared exactly once
 * (an override elsewhere would escape contrast checks) and be plain #rgb or #rrggbb (alpha or hsl() would make
 * a contrast ratio meaningless).
 */
export function readColorToken(css: string, name: string): string {
  const code = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Whole names only (not --x-color-ink), and a value ends at ; or at the closing brace of its block.
  const pattern = new RegExp(`(?<![\\w-])--color-${escaped}\\s*:\\s*([^;}]+)`, 'g');
  const values = [...code.matchAll(pattern)].map((m) => m[1]!.trim());
  if (values.length !== 1) throw new Error(`--color-${name} must be declared exactly once, found ${values.length}`);
  parseHex(values[0]!);
  return values[0]!;
}
