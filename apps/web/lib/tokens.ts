import { parseHex } from './contrast';

/**
 * The value of `--color-<name>` in a stylesheet. Comments are ignored. The token must be declared exactly once
 * (an override elsewhere would escape contrast checks) and be plain #rgb or #rrggbb (alpha or hsl() would make
 * a contrast ratio meaningless).
 */
export function readColorToken(css: string, name: string): string {
  const code = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const values = [...code.matchAll(new RegExp(`--color-${name}\\s*:\\s*([^;]+);`, 'g'))].map((m) => m[1]!.trim());
  if (values.length !== 1) throw new Error(`--color-${name} must be declared exactly once, found ${values.length}`);
  parseHex(values[0]!);
  return values[0]!;
}
