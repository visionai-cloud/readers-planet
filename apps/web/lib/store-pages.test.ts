import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Store pages call the API, which doesn't exist during `next build` (CI, Docker). Each page must opt out of
// build-time rendering itself: layouts and pages render in parallel, so the layout's connection() isn't enough.
// (`dynamic = 'force-dynamic'` would also do it, but it turns off the API cache in lib/api.ts.)
const root = new URL('../app/(store)/', import.meta.url).pathname;
const pages = (readdirSync(root, { recursive: true }) as string[]).filter((f) => /(^|\/)page\.tsx$/.test(f));

describe('store pages', () => {
  it('exist', () => expect(pages.length).toBeGreaterThan(0));

  it.each(pages)('%s renders at request time (awaits connection() first)', (file) => {
    const source = readFileSync(join(root, file), 'utf8');
    expect(source).toMatch(
      /export default async function \w+\([^)]*\)[^{]*\{\s*(\/\/[^\n]*\n\s*)*await connection\(\);/,
    );
  });
});
