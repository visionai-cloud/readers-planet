import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { filmSources, mayPlay } from './hero-film';

describe('mayPlay', () => {
  it('plays on an ordinary connection, or when the browser doesn’t say', () => {
    expect(mayPlay({ reducedMotion: false })).toBe(true);
    expect(mayPlay({ reducedMotion: false, saveData: false, effectiveType: '4g' })).toBe(true);
  });

  it('stays a still picture for people who turn motion off', () => {
    expect(mayPlay({ reducedMotion: true, effectiveType: '4g' })).toBe(false);
  });

  it('doesn’t spend a shopper’s data on it: data saver, or a slow connection', () => {
    expect(mayPlay({ reducedMotion: false, saveData: true })).toBe(false);
    for (const effectiveType of ['slow-2g', '2g', '3g']) {
      expect(mayPlay({ reducedMotion: false, effectiveType })).toBe(false);
    }
  });
});

describe('filmSources', () => {
  it('takes the small film unless the picture is wide or the screen is sharp enough to need the large one', () => {
    expect(filmSources(390, 1).reading).toContain('-760-');
    expect(filmSources(380, 2).reading).toContain('-760-');
    expect(filmSources(600, 1).reading).toContain('-760-');
    expect(filmSources(600, 2).reading).toContain('-1120-');
  });

  it('names films that exist', () => {
    const files = readdirSync(new URL('../public/art', import.meta.url)).map((f) => `/art/${f}`);
    for (const width of [390, 1200]) {
      const { reading, drawing } = filmSources(width, 1);
      expect(files).toContain(reading);
      expect(files).toContain(drawing);
    }
  });
});
