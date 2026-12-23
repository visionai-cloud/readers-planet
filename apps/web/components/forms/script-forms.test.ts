import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

// A form handled only by script (onSubmit, no method or action), sent before the page's script runs, goes as a plain
// GET: its fields land in the address bar, the browser's history and the server's logs, and nothing is saved. Every
// such form waits for the script (useHydrated) before its submit button works. Forms with a method or action (search,
// list filters) are meant to work without script.

const ROOT = join(__dirname, '..', '..');
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? files(join(dir, e.name))
      : e.name.endsWith('.tsx') && !e.name.endsWith('.test.tsx')
        ? [join(dir, e.name)]
        : [],
  );

/** Each `<form …>` opening tag, read to its closing `>` outside braces (so `onSubmit={(e) => …}` stays whole). */
function formTags(source: string): string[] {
  const tags: string[] = [];
  for (let i = source.indexOf('<form'); i !== -1; i = source.indexOf('<form', i + 1)) {
    if (!/[\s>]/.test(source[i + 5] ?? '')) continue;
    let depth = 0;
    let j = i;
    for (; j < source.length; j++) {
      const c = source[j];
      if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '>' && depth === 0) break;
    }
    tags.push(source.slice(i, j + 1));
  }
  return tags;
}

const scriptOnly = (tag: string) => /\bonSubmit=/.test(tag) && !/\b(method|action)=/.test(tag);

describe('forms handled only by script', () => {
  it('are told apart from forms that work without it', () => {
    expect(scriptOnly('<form onSubmit={(e) => submit(e)} noValidate>')).toBe(true);
    expect(scriptOnly('<form method="get" action="/search" onSubmit={go}>')).toBe(false);
    expect(formTags('<form\n  onSubmit={(e) => { a(e); }}\n  className="x">\n<input /></form>')).toEqual([
      '<form\n  onSubmit={(e) => { a(e); }}\n  className="x">',
    ]);
  });

  it('wait for the page’s script before they can be sent', () => {
    const missing = [...files(join(ROOT, 'components')), ...files(join(ROOT, 'app'))]
      .filter((f) => {
        const source = readFileSync(f, 'utf8');
        return formTags(source).some(scriptOnly) && !/\buseHydrated\(/.test(source);
      })
      .map((f) => relative(ROOT, f));
    expect(missing).toEqual([]);
  });
});
