import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast';
import { readColorToken } from './tokens';

// The pairs from design-system/readers-planet/MASTER.md, checked against the real tokens in globals.css.
const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
// The admin keeps its own palette: a block of overrides, for pages that carry data-admin.
const ADMIN = ':root:has([data-admin])';
const adminCss = css.slice(css.indexOf(`${ADMIN} {`), css.indexOf('}', css.indexOf(`${ADMIN} {`)) + 1);
const storeCss = css.replace(adminCss, '');
const token = (name: string) => readColorToken(storeCss, name);
const adminToken = (name: string) =>
  adminCss.includes(`--color-${name}:`) ? readColorToken(adminCss, name) : token(name);

const TEXT = 4.5; // WCAG 1.4.3, normal text
const UI = 3; // WCAG 1.4.11, input edges, icons, focus rings

/** Pairs both palettes use. */
const pairs: [string, string, string, number][] = [
  ['ink on paper', 'ink', 'paper', TEXT],
  ['ink-2 on paper', 'ink-2', 'paper', TEXT],
  ['ink-3 on paper', 'ink-3', 'paper', TEXT],
  ['ink-3 on soft', 'ink-3', 'soft', TEXT],
  ['faint (old price) on surface', 'faint', 'surface', TEXT],
  ['surface on ink (dark button)', 'surface', 'ink', TEXT],
  ['surface on whatsapp', 'surface', 'whatsapp', TEXT],
  ['ok on surface', 'ok', 'surface', TEXT],
  ['ok-ink on ok-soft (Added)', 'ok-ink', 'ok-soft', TEXT],
  ['warn on surface', 'warn', 'surface', TEXT],
  ['warn on soft', 'warn', 'soft', TEXT],
  ['bad on surface', 'bad', 'surface', TEXT],
  ['bad on bad-soft (sale badge)', 'bad', 'bad-soft', TEXT],
  ['info on info-soft (admin badges)', 'info', 'info-soft', TEXT],
  ['brand-ink on brand-soft', 'brand-ink', 'brand-soft', TEXT],
  // Ink surfaces: toasts and other dark panels.
  ['paper on ink', 'paper', 'ink', TEXT],
  ['on-dark on ink', 'on-dark', 'ink', TEXT],
  ['on-dark-2 (secondary text) on ink', 'on-dark-2', 'ink', TEXT],
  ['brand-light (links) on ink', 'brand-light', 'ink', TEXT],
  // Stock dots sit next to their text label, so they need the non-text minimum.
  ['ok (in-stock dot) on surface', 'ok', 'surface', UI],
  ['pre (pre-order dot) on surface', 'pre', 'surface', UI],
  ['faint (out-of-stock dot) on paper', 'faint', 'paper', UI],
  ['input-border on surface', 'input-border', 'surface', UI],
  ['input-border on paper', 'input-border', 'paper', UI],
  ['input-border on soft', 'input-border', 'soft', UI],
  ['on-dark-border (ghost buttons) on ink', 'on-dark-border', 'ink', UI],
  // Focus ring: one mid-tone outline that must stand out on every light and dark surface.
  ['focus on paper', 'focus', 'paper', UI],
  ['focus on surface', 'focus', 'surface', UI],
  ['focus on soft', 'focus', 'soft', UI],
  ['focus on brand-soft (selected options)', 'focus', 'brand-soft', UI],
  ['focus on ink (dark areas)', 'focus', 'ink', UI],
];

const storeOnly: [string, string, string, number][] = [
  ['surface on brand (primary button)', 'surface', 'brand', TEXT],
  ['surface on brand-strong (primary button, pressed or pointed at)', 'surface', 'brand-strong', TEXT],
  ['brand (Urdu names, ranks) on surface', 'brand', 'surface', TEXT],
  ['brand on soft (the footer, the Urdu shelf)', 'brand', 'soft', TEXT],
  ['brand-ink on rose (tags)', 'brand-ink', 'rose', TEXT],
  ['ink-3 on brand-soft (the print band)', 'ink-3', 'brand-soft', TEXT],
  ['brand-strong on rose (department volumes in the bookcase)', 'brand-strong', 'rose', TEXT],
  ['brand on brand-soft (their covers)', 'brand', 'brand-soft', TEXT],
  ['brand-ink on brand-light (a filter chip, pointed at)', 'brand-ink', 'brand-light', TEXT],
  ['brand on rose (their emblems)', 'brand', 'rose', UI],
  ['input-border on brand-soft', 'input-border', 'brand-soft', UI],
];

const adminOnly: [string, string, string, number][] = [
  ['ink on brand (primary button)', 'ink', 'brand', TEXT],
  ['side-ink (sidebar links) on side', 'side-ink', 'side', TEXT],
  ['side-muted (sidebar group names) on side', 'side-muted', 'side', TEXT],
  ['ink-3 on admin-bg', 'ink-3', 'admin-bg', TEXT],
];

describe('store colours meet WCAG contrast', () => {
  it.each([...pairs, ...storeOnly])('%s', (_name, fg, bg, min) => {
    expect(contrastRatio(token(fg), token(bg))).toBeGreaterThanOrEqual(min);
  });
});

describe('admin colours meet WCAG contrast', () => {
  it.each([...pairs, ...adminOnly])('%s', (_name, fg, bg, min) => {
    expect(contrastRatio(adminToken(fg), adminToken(bg))).toBeGreaterThanOrEqual(min);
  });
});

describe('the admin keeps the look it had before the store was redesigned', () => {
  // What globals.css held for every page until then.
  it.each(
    Object.entries({
      paper: '#fbfbf9',
      soft: '#f0f2f6',
      ink: '#172033',
      'ink-2': '#3a4356',
      'ink-3': '#4a5468',
      faint: '#6b7280',
      line: '#e3e5ea',
      'line-strong': '#c5cbd6',
      'input-border': '#7a8599',
      brand: '#f2b33d',
      'brand-soft': '#fff4dc',
      'brand-ink': '#8a5a00',
      'brand-light': '#f2c66b',
      ok: '#1e7b4f',
      'ok-soft': '#e3f1ea',
      'ok-ink': '#14603a',
      bad: '#a32019',
      'bad-soft': '#fbe7e5',
      shelf: '#e8e1d3',
      'on-dark': '#e6e9f0',
      'on-dark-2': '#c9d0dd',
      'on-dark-border': '#8c96ab',
      focus: '#a47020',
    }),
  )('%s', (name, hex) => {
    expect(adminToken(name)).toBe(hex);
  });

  it('dark text on its buttons, which keep their corners, and its own headline face', () => {
    expect(adminCss).toMatch(/--primary-foreground: var\(--color-ink\);/);
    expect(adminCss).toMatch(/--button-radius: 10px;/);
    expect(adminCss).toMatch(
      /--field-height: 48px;\n\s*--field-radius: 10px;\n\s*--field-label: 0\.875rem;\n\s*--field-label-line: calc\(1\.25 \/ 0\.875\);/,
    );
    expect(adminCss).toMatch(/--field-tick: var\(--color-ink\);/);
    expect(adminCss).toMatch(/--logo-ring: var\(--color-ink\);/);
    expect(adminCss).toMatch(/--font-serif: var\(--font-literata\)/);
  });
});

describe('colour utilities', () => {
  it("resets Tailwind's stock palette, so only the tested tokens can be used (no text-amber-600, text-gray-400…)", () => {
    const theme = css.slice(css.indexOf('@theme'));
    expect(theme).toMatch(/@theme\s*\{\s*(\/\*[\s\S]*?\*\/\s*)?--color-\*\s*:\s*initial;/);
  });
});

describe('shadcn/ui variables', () => {
  // The mapping in design-system/readers-planet/MASTER.md ("Components").
  const expected: Record<string, string> = {
    background: 'paper',
    foreground: 'ink',
    card: 'surface',
    popover: 'surface',
    primary: 'brand',
    'primary-hover': 'brand-strong',
    'primary-foreground': 'surface',
    secondary: 'soft',
    muted: 'soft',
    'muted-foreground': 'ink-3',
    accent: 'brand-soft',
    destructive: 'bad',
    border: 'line',
    input: 'input-border',
    ring: 'focus',
  };

  it.each(Object.entries(expected))('--%s points at our --color-%s token', (name, tokenName) => {
    const m = storeCss.match(new RegExp(`(?<![\\w-])--${name}:\\s*var\\(--color-([a-z0-9-]+)\\)`));
    expect(m?.[1]).toBe(tokenName);
  });

  it('defines no dark theme', () => {
    expect(css).not.toMatch(/\.dark\s*\{/);
  });
});
