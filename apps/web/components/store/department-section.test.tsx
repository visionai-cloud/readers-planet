import type { CategoryNode } from '@rp/shared/catalog';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DepartmentSection } from './department-section';

const node = (path: string, name: string, workCount: number, children: CategoryNode[] = []): CategoryNode => ({
  path,
  name,
  nameUr: null,
  workCount,
  children,
});
const links = (markup: string) =>
  [...markup.matchAll(/<a[^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/g)].map(([, href, label]) => [
    (label ?? '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
    href,
  ]);

describe('DepartmentSection', () => {
  it('lists each shelf with the shelves inside it underneath', () => {
    const html = renderToStaticMarkup(
      <DepartmentSection
        dept={node('non-fiction', 'Non-fiction', 5, [
          node('non-fiction/self-help', 'Self-help', 4, [
            node('non-fiction/self-help/habits-and-productivity', 'Habits and productivity', 3),
            node('non-fiction/self-help/mindfulness', 'Mindfulness', 1),
          ]),
          node('non-fiction/history', 'History', 1),
        ])}
      />,
    );
    expect(links(html)).toEqual([
      ['Non-fiction', '/categories/non-fiction'],
      ['All non-fiction', '/categories/non-fiction'],
      ['Self-help 4 books', '/categories/non-fiction/self-help'],
      ['Habits and productivity', '/categories/non-fiction/self-help/habits-and-productivity'],
      ['Mindfulness', '/categories/non-fiction/self-help/mindfulness'],
      ['History 1 book', '/categories/non-fiction/history'],
    ]);
    // The inner shelves are a list of their own, inside their shelf's item.
    expect(html).toMatch(/Self-help.*?<ul[^>]*>.*Habits and productivity.*Mindfulness.*?<\/ul><\/li>/);
    expect(html).toContain('5 books');
  });

  it('says 1 book for a department with one', () => {
    const html = renderToStaticMarkup(<DepartmentSection dept={node('young-adult', 'Young adult', 1)} />);
    expect(html).toContain('>1 book<');
  });
});
