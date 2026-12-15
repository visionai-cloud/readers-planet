import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast';
import { readColorToken } from './tokens';

// The pairs from design-system/readers-planet/MASTER.md, checked against the real tokens in globals.css.
const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
const token = (name: string) => readColorToken(css, name);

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
  // Focus ring: one mid-tone outline that must stand out on every light and dark surface.
  ['ring on paper', 'ring', 'paper', UI],
  ['ring on surface', 'ring', 'surface', UI],
  ['ring on soft', 'ring', 'soft', UI],
  ['ring on marigold-soft (selected options)', 'ring', 'marigold-soft', UI],
  ['ring on ink (dark areas)', 'ring', 'ink', UI],
];

describe('design tokens meet WCAG contrast', () => {
  it.each(pairs)('%s', (_name, fg, bg, min) => {
    expect(contrastRatio(token(fg), token(bg))).toBeGreaterThanOrEqual(min);
  });
});
