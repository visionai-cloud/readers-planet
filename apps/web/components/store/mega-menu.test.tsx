import type { CategoryNode } from '@rp/shared/catalog';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Shelves } from './mega-menu';

const node = (path: string, name: string, workCount: number, children: CategoryNode[] = []): CategoryNode => ({
  path,
  name,
  nameUr: null,
  workCount,
  children,
});
const links = (markup: string) =>
  [...markup.matchAll(/<a[^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/g)].map(([, href, label]) => [
    (label ?? '').replace(/<[^>]+>/g, '').trim(),
    href,
  ]);

describe('Shelves', () => {
  it('lists each shelf with its book count when it has no shelves of its own', () => {
    const html = renderToStaticMarkup(
      <Shelves
        dept={node('non-fiction', 'Non-fiction', 4, [
          node('non-fiction/self-help', 'Self-help', 3),
          node('non-fiction/history', 'History', 1),
        ])}
        total={3}
      />,
    );
    expect(links(html)).toEqual([
      ['Non-fiction', '/categories/non-fiction'],
      ['View all non-fiction', '/categories/non-fiction'],
      ['Self-help', '/categories/non-fiction/self-help'],
      ['History', '/categories/non-fiction/history'],
      ['See all 3 categories A–Z', '/categories'],
      // Desktop's way to the authors.
      ['Authors A–Z', '/authors'],
    ]);
    expect(html).toContain('3 books');
    expect(html).toContain('1 book<');
  });

  it('lists the first five shelves under a shelf, then View all for the rest', () => {
    const leaves = ['Subcontinent', 'Partition', 'Islamic history', 'World wars', 'Ancient history', 'Mughals'].map(
      (name) => node(`non-fiction/history/${name.toLowerCase().replace(/ /g, '-')}`, name, 1),
    );
    const html = renderToStaticMarkup(
      <Shelves
        dept={node('non-fiction', 'Non-fiction', 6, [node('non-fiction/history', 'History', 6, leaves)])}
        total={8}
      />,
    );
    const shown = links(html).slice(2, -2);
    expect(shown).toEqual([
      ['History', '/categories/non-fiction/history'],
      ['Subcontinent', '/categories/non-fiction/history/subcontinent'],
      ['Partition', '/categories/non-fiction/history/partition'],
      ['Islamic history', '/categories/non-fiction/history/islamic-history'],
      ['World wars', '/categories/non-fiction/history/world-wars'],
      ['Ancient history', '/categories/non-fiction/history/ancient-history'],
      // Its accessible name says which shelf it is for.
      ['View all history', '/categories/non-fiction/history'],
    ]);
    expect(html).not.toContain('Mughals');
    expect(html).not.toContain('6 books');
  });

  it('names each View all after its shelf, keeping proper nouns’ capitals', () => {
    const html = renderToStaticMarkup(
      <Shelves
        dept={node('fiction', 'Fiction', 2, [
          node('fiction/pakistani-writing-in-english', 'Pakistani writing in English', 2, [
            node('fiction/pakistani-writing-in-english/novels', 'Novels', 2),
          ]),
        ])}
        total={3}
      />,
    );
    expect(links(html)).toContainEqual([
      'View all Pakistani writing in English',
      '/categories/fiction/pakistani-writing-in-english',
    ]);
  });

  it('gives a department with no shelves its book count', () => {
    const html = renderToStaticMarkup(<Shelves dept={node('islamic', 'Islamic', 2)} total={1} />);
    expect(html).toContain('2 books.');
  });
});
