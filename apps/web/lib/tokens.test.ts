import { describe, expect, it } from 'vitest';
import { readColorToken } from './tokens';

describe('readColorToken', () => {
  it('reads a plain hex token', () => {
    expect(readColorToken('@theme { --color-ink: #172033; }', 'ink')).toBe('#172033');
    expect(readColorToken('--color-ink:#fff;', 'ink')).toBe('#fff');
  });

  it('ignores declarations inside comments', () => {
    expect(readColorToken('/* was --color-warn: #b26a00; */ --color-warn: #9a5c00;', 'warn')).toBe('#9a5c00');
  });

  it('rejects a missing token', () => {
    expect(() => readColorToken('--color-ink: #172033;', 'warn')).toThrow(/exactly once/);
  });

  it('rejects a token declared twice, so an override elsewhere cannot escape the checks', () => {
    expect(() => readColorToken('--color-ink: #172033; .dark { --color-ink: #ffffff; }', 'ink')).toThrow(
      /exactly once/,
    );
  });

  it('rejects values that are not plain #rgb or #rrggbb', () => {
    for (const value of ['#17203380', 'hsl(220 38% 15%)', 'var(--x)', '#12345']) {
      expect(() => readColorToken(`--color-ink: ${value};`, 'ink'), value).toThrow(TypeError);
    }
  });

  it('reads the last declaration in a block even without a trailing semicolon', () => {
    expect(
      readColorToken('@theme { --color-focus: #a47020 }\n@layer base { a { outline: 3px solid red; } }', 'focus'),
    ).toBe('#a47020');
  });

  it('matches whole token names only', () => {
    expect(readColorToken('--x-color-ink: #ffffff; --color-ink: #172033;', 'ink')).toBe('#172033');
    expect(readColorToken('--color-ink-2: #3a4356; --color-ink: #172033;', 'ink')).toBe('#172033');
  });

  it('treats regex characters in the name literally', () => {
    expect(() => readColorToken('--color-axb: #000000;', 'a.b')).toThrow(/exactly once/);
  });
});
