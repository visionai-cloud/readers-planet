import { PAGE_TOO_LARGE, VIDEO_LINK_PROBLEM } from '@rp/shared/look-inside';
import { describe, expect, it } from 'vitest';
import { addedMessage, moved, pageFileProblem, videoLinkProblem } from './admin-look-inside';

describe('pageFileProblem', () => {
  it('takes JPEG, PNG and WebP (or a file of unknown type: the API reads it) up to 5 MB', () => {
    expect(pageFileProblem({ type: 'image/jpeg', size: 1000 })).toBeNull();
    expect(pageFileProblem({ type: '', size: 1000 })).toBeNull();
    expect(pageFileProblem({ type: 'image/gif', size: 1000 })).toBe('Choose a JPEG, PNG or WebP image.');
    expect(pageFileProblem({ type: 'image/png', size: 5 * 1024 * 1024 + 1 })).toBe(PAGE_TOO_LARGE);
  });
});

describe('videoLinkProblem', () => {
  it('takes a YouTube link, or nothing (no video); says what to paste otherwise', () => {
    expect(videoLinkProblem('https://youtu.be/dQw4w9WgXcQ')).toBeNull();
    expect(videoLinkProblem('  ')).toBeNull();
    expect(videoLinkProblem('https://vimeo.com/1')).toBe(VIDEO_LINK_PROBLEM);
  });
});

describe('moved', () => {
  it('moves one page a place earlier or later, and nowhere past the ends', () => {
    expect(moved(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moved(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    expect(moved(['a', 'b', 'c'], 0, -1)).toBeNull();
    expect(moved(['a', 'b', 'c'], 2, 1)).toBeNull();
  });
});

describe('addedMessage', () => {
  it('says how many pages went in, and how many didn’t', () => {
    expect(addedMessage(1, 1)).toBe('Page added.');
    expect(addedMessage(3, 3)).toBe('3 pages added.');
    expect(addedMessage(2, 3)).toBe('2 of 3 pages added.');
    expect(addedMessage(0, 2)).toBeNull();
  });
});
