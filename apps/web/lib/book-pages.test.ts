import { describe, expect, it } from 'vitest';
import { bookFaces, leavesOf, settle, shownAt, spreadName, spreadWithPage } from './book-pages';

const page = (caption: string | null = null) => ({ caption });
const pages = (n: number) => Array.from({ length: n }, () => page());

describe('bookFaces', () => {
  it('starts with the title page and ends by saying so, on right-hand pages', () => {
    for (const n of [1, 2, 3, 4, 12, 13]) {
      const faces = bookFaces(n);
      expect(faces[0]).toBe('title');
      expect(faces.at(-1)).toBe('end');
      // Right-hand pages are the even ones; the last one lies on the back cover.
      expect(faces.length % 2).toBe(1);
      expect(faces.filter((f) => typeof f === 'number')).toEqual([...Array(n).keys()]);
    }
  });

  it('leaves the back of the title page empty when the pages need it', () => {
    expect(bookFaces(3)).toEqual(['title', 0, 1, 2, 'end']);
    expect(bookFaces(2)).toEqual(['title', 'blank', 0, 1, 'end']);
  });

  it('has a leaf for every two pages', () => {
    expect(leavesOf(bookFaces(1))).toBe(1);
    expect(leavesOf(bookFaces(2))).toBe(2);
    expect(leavesOf(bookFaces(12))).toBe(7);
  });
});

describe('what is open', () => {
  const faces = bookFaces(4); // title | blank 0 | 1 2 | 3 end
  it('knows the sample pages on both sides', () => {
    expect(shownAt(faces, 0)).toEqual([]);
    expect(shownAt(faces, 1)).toEqual([0]);
    expect(shownAt(faces, 2)).toEqual([1, 2]);
    expect(shownAt(faces, 3)).toEqual([3]);
  });

  it('finds where a page is', () => {
    expect([0, 1, 2, 3].map((p) => spreadWithPage(faces, p))).toEqual([1, 2, 2, 3]);
  });

  it('says it in words', () => {
    expect(spreadName(faces, 0, pages(4))).toBe('Title page');
    expect(spreadName(faces, 1, pages(4))).toBe('Page 1 of 4');
    expect(spreadName(faces, 2, pages(4))).toBe('Pages 2 and 3 of 4');
    expect(spreadName(faces, 3, pages(4))).toBe('Page 4 of 4');
  });

  it('uses the captions staff gave the pages', () => {
    const named = [page('Contents'), page('Chapter one'), page(), page()];
    expect(spreadName(faces, 1, named)).toBe('Contents, page 1 of 4');
    expect(spreadName(faces, 2, named)).toBe('Chapter one, pages 2 and 3 of 4');
  });

  it('names a single page as one', () => {
    expect(spreadName(bookFaces(1), 1, pages(1))).toBe('Page 1 of 1');
  });
});

describe('settle', () => {
  const at = (from: number, moved: number, speed = 0) => settle({ from, turned: moved * 0.62, moved, speed });

  it('stays for a small nudge', () => {
    expect(at(0, 20)).toBe(0);
    expect(at(1, -30)).toBe(1);
  });

  it('turns over for a drag of about a third of the book', () => {
    expect(at(0, 80)).toBe(1);
    expect(at(0, -80)).toBe(-1);
  });

  it('turns over for a short, quick flick, in its direction only', () => {
    expect(at(0, 30, 0.9)).toBe(1);
    expect(at(0, -30, -0.9)).toBe(-1);
    expect(at(0, 30, -0.9)).toBe(0);
  });

  it('follows a long drag as far as it went', () => {
    expect(at(0, 330)).toBe(1);
    expect(at(0, 560)).toBe(2);
  });
});
