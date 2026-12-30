import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { LookInside } from '@/lib/look-inside';
import { BookStage, type StageBook } from './book-stage';

const book: StageBook = {
  slug: 'raja-gidh',
  title: 'Raja Gidh',
  titleUr: 'راجہ گدھ',
  author: 'Bano Qudsia',
  publisher: 'Sang-e-Meel',
  coverPath: null,
  languageCode: 'ur',
  hardcover: false,
  blurb: 'A novel.',
};
const html = (over: Partial<StageBook> = {}, look: LookInside | null = null) =>
  renderToStaticMarkup(<BookStage book={{ ...book, ...over }} look={look} />);
const page = { id: 'p1', src: 'https://covers.example.test/p1.png', caption: null };

// What the server sends, before any script: the turning and the pages are in e2e/book-stage.spec.ts.
describe('BookStage', () => {
  it('binds a book on the side its language is read from', () => {
    expect(html()).toContain('data-bound="right"');
    expect(html({ languageCode: 'en' })).toContain('data-bound="left"');
  });

  it('puts the Urdu title on the spine of an Urdu book, and the English one on others', () => {
    const spine = (markup: string) => markup.match(/--title-ems:[^>]*>(.*?)<\/div>/)![1]!;
    expect(spine(html())).toContain('راجہ گدھ');
    expect(spine(html({ languageCode: 'en' }))).toContain('Raja Gidh');
  });

  it('offers to open the book only when staff added pages, and the video only when there is one', () => {
    expect(html()).not.toContain('Look inside');
    expect(html({}, { pages: [page], video: null })).toMatch(/href="#look-inside".*Look inside.*1 sample page/s);
    const video = html({}, { pages: [], video: { embedUrl: 'https://www.youtube-nocookie.com/embed/x', tall: false } });
    expect(video).toContain('the flip-through video');
    expect(video).not.toContain('Look inside');
  });

  it('keeps the drawn book from screen readers: its words are on the page', () => {
    const markup = html();
    expect(markup.indexOf('data-front-cover')).toBeGreaterThan(
      markup.lastIndexOf('aria-hidden="true"', markup.indexOf('data-front-cover')),
    );
    expect(markup).toContain('A novel.');
  });
});
