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
  ['ink-3 on paper', 'ink-3', 'paper', TEXT],
  ['ink-3 on soft', 'ink-3', 'soft', TEXT],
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
  ['input-border on paper', 'input-border', 'paper', UI],
  ['input-border on soft', 'input-border', 'soft', UI],
  ['on-dark-border (ghost buttons) on ink', 'on-dark-border', 'ink', UI],
  // Focus ring: one mid-tone outline that must stand out on every light and dark surface.
  ['focus on paper', 'focus', 'paper', UI],
  ['focus on surface', 'focus', 'surface', UI],
  ['focus on soft', 'focus', 'soft', UI],
  ['focus on marigold-soft (selected options)', 'focus', 'marigold-soft', UI],
  ['focus on ink (dark areas)', 'focus', 'ink', UI],
];

describe('design tokens meet WCAG contrast', () => {
  it.each(pairs)('%s', (_name, fg, bg, min) => {
    expect(contrastRatio(token(fg), token(bg))).toBeGreaterThanOrEqual(min);
  });
});

describe('colour utilities', () => {
  it("resets Tailwind's stock palette, so only the tested tokens can be used (no text-amber-600, text-gray-400…)", () => {
    const theme = css.slice(css.indexOf('@theme'));
    expect(theme).toMatch(/@theme\s*\{\s*(\/\*[\s\S]*?\*\/\s*)?--color-\*\s*:\s*initial;/);
  });
});
