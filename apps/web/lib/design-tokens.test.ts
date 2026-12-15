import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast';

// The pairs from design-system/readers-planet/MASTER.md, checked against the real tokens in globals.css.
const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');

/**
 * The value of --color-<name>. It must be declared exactly once (an override elsewhere would escape this test)
 * and be plain #rgb or #rrggbb: an alpha channel or a function such as hsl() would make the ratio meaningless.
 */
function token(name: string): string {
  const values = [...css.matchAll(new RegExp(`--color-${name}\\s*:\\s*([^;]+);`, 'g'))].map((m) => m[1]!.trim());
  if (values.length !== 1)
    throw new Error(`--color-${name} must be declared exactly once in globals.css, found ${values.length}`);
  const value = values[0]!;
  if (!/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value))
    throw new Error(`--color-${name} must be #rgb or #rrggbb, got ${value}`);
  return value;
}

const TEXT = 4.5; // WCAG 1.4.3, normal text
const UI = 3; // WCAG 1.4.11, input edges, icons, focus rings

const pairs: [string, string, string, number][] = [
  ['ink on paper', 'ink', 'paper', TEXT],
  ['ink-2 on paper', 'ink-2', 'paper', TEXT],
  ['muted on paper', 'muted', 'paper', TEXT],
  ['muted on soft', 'muted', 'soft', TEXT],
  ['faint (old price) on surface', 'faint', 'surface', TEXT],
  ['ink on marigold (primary button)', 'ink', 'marigold', TEXT],
  ['surface on ink (dark button)', 'surface', 'ink', TEXT],
  ['surface on whatsapp', 'surface', 'whatsapp', TEXT],
  ['ok on surface', 'ok', 'surface', TEXT],
  ['warn on surface', 'warn', 'surface', TEXT],
  ['warn on soft', 'warn', 'soft', TEXT],
  ['bad on surface', 'bad', 'surface', TEXT],
  ['marigold-ink on marigold-soft', 'marigold-ink', 'marigold-soft', TEXT],
  ['input-border on surface', 'input-border', 'surface', UI],
  // Focus ring: the dark outline carries contrast on light surfaces, the marigold halo on dark ones.
  ['ring on paper', 'ring', 'paper', UI],
  ['ring on surface', 'ring', 'surface', UI],
  ['ring-halo on ink', 'ring-halo', 'ink', UI],
];

describe('design tokens meet WCAG contrast', () => {
  it.each(pairs)('%s', (_name, fg, bg, min) => {
    expect(contrastRatio(token(fg), token(bg))).toBeGreaterThanOrEqual(min);
  });
});

describe('token parsing guards', () => {
  it('rejects tokens that are missing, duplicated or not plain hex', () => {
    expect(() => token('does-not-exist')).toThrow(/exactly once/);
  });
});
