import { POST_LINK_PROBLEM } from '@rp/shared/content';
import { POST_IMAGE_TOO_LARGE } from '@rp/shared/social';
import { describe, expect, it } from 'vitest';
import { postImageProblem, postLinkProblem, postPlace } from './admin-social';
import { moved } from './move';

describe('postImageProblem', () => {
  it('takes JPEG, PNG and WebP (or a file of unknown type: the API reads it) up to 5 MB', () => {
    expect(postImageProblem({ type: 'image/webp', size: 1000 })).toBeNull();
    expect(postImageProblem({ type: '', size: 1000 })).toBeNull();
    expect(postImageProblem({ type: 'image/gif', size: 1000 })).toBe('Choose a JPEG, PNG or WebP image.');
    expect(postImageProblem({ type: 'image/jpeg', size: 5 * 1024 * 1024 + 1 })).toBe(POST_IMAGE_TOO_LARGE);
  });
});

describe('postLinkProblem', () => {
  it('takes an https link to a post on the shop’s networks', () => {
    expect(postLinkProblem('https://www.instagram.com/p/C1a2b3c4d5/')).toBeNull();
    expect(postLinkProblem('  https://youtu.be/dQw4w9WgXcQ ')).toBeNull();
    expect(postLinkProblem('http://www.instagram.com/p/C1a2b3c4d5/')).toBe(POST_LINK_PROBLEM);
    expect(postLinkProblem('https://example.com/p/1')).toBe(POST_LINK_PROBLEM);
    expect(postLinkProblem('')).toBe(POST_LINK_PROBLEM);
  });
});

describe('postPlace', () => {
  it('says which posts the home page shows, and which wait', () => {
    expect(postPlace(0)).toBe('On the home page');
    expect(postPlace(5)).toBe('On the home page');
    expect(postPlace(6)).toBe('Waiting: shows when one above goes');
  });
});

describe('moved', () => {
  it('moves one item a place earlier or later, and nowhere past the ends', () => {
    expect(moved(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moved(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    expect(moved(['a', 'b', 'c'], 0, -1)).toBeNull();
    expect(moved(['a', 'b', 'c'], 2, 1)).toBeNull();
  });
});
