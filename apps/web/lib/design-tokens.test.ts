import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast';

// The pairs from design-system/readers-planet/MASTER.md, checked against the real tokens in globals.css.
const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
const token = (name: string) => {
  const m = css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{3,6})`));
  if (!m?.[1]) throw new Error(`Token --color-${name} not found in globals.css`);
  return m[1];
};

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
  ['ring on paper', 'ring', 'paper', UI],
  ['ring-on-dark on ink', 'ring-on-dark', 'ink', UI],
];

describe('design tokens meet WCAG contrast', () => {
  it.each(pairs)('%s', (_name, fg, bg, min) => {
    expect(contrastRatio(token(fg), token(bg))).toBeGreaterThanOrEqual(min);
  });
});
